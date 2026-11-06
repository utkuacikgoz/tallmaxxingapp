import { Platform } from 'react-native';
import Purchases, {
  LOG_LEVEL,
  PURCHASES_ERROR_CODE,
  RECURRENCE_MODE,
  type CustomerInfo,
  type PurchasesPackage,
  type StoreProductChangeInfo,
  type SubscriptionOption,
} from 'react-native-purchases';

import { AppConfig } from '@/config/app-config';
import { FREE_STATUS, type EntitlementService, type EntitlementStatus, type PlanPackage } from './types';

function toStatus(info: CustomerInfo): EntitlementStatus {
  const pro = info.entitlements.active[AppConfig.entitlements.pro];
  const multi = info.entitlements.active[AppConfig.entitlements.multiChild];
  const everPro = info.entitlements.all[AppConfig.entitlements.pro] != null;
  if (!pro) return { ...FREE_STATUS, hadPro: everPro, managementURL: info.managementURL };
  const productId = pro.productIdentifier.toLowerCase();
  const plan = productId.includes('weekly') ? 'weekly' : 'annual';
  return {
    isPro: true,
    multiChild: multi != null,
    plan,
    isTrial: pro.periodType === 'TRIAL',
    willRenew: pro.willRenew,
    expiresAt: pro.expirationDate,
    hadPro: true,
    managementURL: info.managementURL,
  };
}

function toPackage(plan: 'annual' | 'weekly', p: PurchasesPackage): PlanPackage {
  return { plan, priceString: p.product.priceString, price: p.product.price, currencyCode: p.product.currencyCode, ref: p };
}

function toOptionPackage(plan: 'annual' | 'weekly', option: SubscriptionOption): PlanPackage {
  const price = option.fullPricePhase?.price;
  if (!price) throw new Error(`RevenueCat ${plan} subscription option is missing its recurring price`);
  return { plan, priceString: price.formatted, price: price.amountMicros / 1_000_000, currencyCode: price.currencyCode, ref: option };
}

function hasAndroidBillingPeriod(option: SubscriptionOption, period: 'annual' | 'weekly'): boolean {
  if (option.isPrepaid || !option.billingPeriod || option.pricingPhases.length !== 1 || !option.fullPricePhase) return false;
  const recurring = option.pricingPhases[0];
  const periodMatches = period === 'annual'
    ? option.billingPeriod.unit === 'YEAR' && option.billingPeriod.value === 1
    : (option.billingPeriod.unit === 'WEEK' && option.billingPeriod.value === 1) ||
      (option.billingPeriod.unit === 'DAY' && option.billingPeriod.value === 7);
  return periodMatches && recurring?.recurrenceMode === RECURRENCE_MODE.INFINITE_RECURRING &&
    recurring.billingCycleCount === null && recurring.price.amountMicros > 0 &&
    recurring.billingPeriod.unit === option.billingPeriod.unit && recurring.billingPeriod.value === option.billingPeriod.value &&
    option.fullPricePhase.billingPeriod.unit === option.billingPeriod.unit &&
    option.fullPricePhase.billingPeriod.value === option.billingPeriod.value &&
    option.fullPricePhase.recurrenceMode === RECURRENCE_MODE.INFINITE_RECURRING &&
    option.fullPricePhase.billingCycleCount === null && option.fullPricePhase.price.amountMicros > 0;
}

function hasIOSBillingPeriod(pkg: PurchasesPackage, period: 'annual' | 'weekly'): boolean {
  return period === 'annual'
    ? pkg.product.subscriptionPeriod === 'P1Y'
    : pkg.product.subscriptionPeriod === 'P1W' || pkg.product.subscriptionPeriod === 'P7D';
}

/**
 * RevenueCat behind the EntitlementService interface (brief §5.6). Anonymous app user IDs only;
 * no attributes about the child are ever sent.
 */
export function createRevenueCatService(apiKey: string): EntitlementService {
  return {
    kind: 'revenuecat',
    async configure() {
      if (__DEV__) await Purchases.setLogLevel(LOG_LEVEL.WARN);
      Purchases.configure({ apiKey });
    },
    async getStatus() {
      return toStatus(await Purchases.getCustomerInfo());
    },
    async getOffering() {
      const offerings = await Purchases.getOfferings();
      const current = offerings.current;
      if (!current) throw new Error('No current offering');
      const byId = (id: string) => current.availablePackages.find((p) => p.identifier === id) ?? null;
      const annual = current.annual ?? byId(AppConfig.packages.annual);
      const weekly = current.weekly ?? byId(AppConfig.packages.weekly);
      if (!annual || !weekly) throw new Error('Offering is missing a plan');

      if (Platform.OS === 'android') {
        const annualBase = annual.product.subscriptionOptions?.find((option) => option.isBasePlan);
        const weeklyBase = weekly.product.subscriptionOptions?.find((option) => option.isBasePlan);
        if (!annualBase || !weeklyBase || !hasAndroidBillingPeriod(annualBase, 'annual') || !hasAndroidBillingPeriod(weeklyBase, 'weekly')) {
          throw new Error('Offering is missing a valid annual or weekly Google Play base plan');
        }

        // Base plans only: no free trial is sold (App Review 3.1.2).
        return {
          annual: toOptionPackage('annual', annualBase),
          weekly: toOptionPackage('weekly', weeklyBase),
          isExample: false,
        };
      }

      if (!hasIOSBillingPeriod(annual, 'annual') || annual.product.introPrice || !hasIOSBillingPeriod(weekly, 'weekly') || weekly.product.introPrice) {
        throw new Error('Offering does not match the disclosed App Store plan periods (no introductory offers)');
      }

      return {
        annual: toPackage('annual', annual),
        weekly: toPackage('weekly', weekly),
        isExample: false,
      };
    },
    async purchase(plan) {
      let androidProductChange: StoreProductChangeInfo | undefined;
      if (Platform.OS === 'android' && plan === 'annual') {
        const customerInfo = await Purchases.getCustomerInfo();
        const currentPro = customerInfo.entitlements.active[AppConfig.entitlements.pro];
        if (currentPro && toStatus(customerInfo).plan === 'weekly') {
          const planIdentifier = currentPro.productPlanIdentifier;
          if (!planIdentifier) throw new Error('Google Play did not provide the active subscription plan needed for a safe plan change.');
          androidProductChange = {
            oldProductIdentifier: planIdentifier.includes(':')
              ? planIdentifier
              : currentPro.productIdentifier.includes(':')
                ? currentPro.productIdentifier
                : `${currentPro.productIdentifier}:${planIdentifier}`,
            replacementMode: Purchases.STORE_REPLACEMENT_MODE.WITHOUT_PRORATION,
          };
        }
      }
      const offering = await this.getOffering();
      try {
        const selected = plan === 'annual' ? offering.annual : offering.weekly;
        // Android: never hand Google the package default, which can select an introductory offer implicitly.
        const info: CustomerInfo = Platform.OS === 'android'
          ? (await Purchases.purchaseSubscriptionOption(selected.ref as SubscriptionOption, androidProductChange)).customerInfo
          : (await Purchases.purchasePackage(selected.ref as PurchasesPackage)).customerInfo;
        return { status: 'purchased', entitlement: toStatus(info) };
      } catch (e) {
        const err = e as { userCancelled?: boolean | null; code?: string };
        if (err.userCancelled || err.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return { status: 'cancelled' };
        if (err.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { status: 'pending' };
        throw e;
      }
    },
    async restore() {
      return toStatus(await Purchases.restorePurchases());
    },
    onChange(cb) {
      const listener = (info: CustomerInfo) => cb(toStatus(info));
      Purchases.addCustomerInfoUpdateListener(listener);
      return () => Purchases.removeCustomerInfoUpdateListener(listener);
    },
    async manageSubscriptions() {
      if (Platform.OS === 'ios') return Purchases.showManageSubscriptions();
      const status = await this.getStatus();
      const { Linking } = await import('react-native');
      await Linking.openURL(status.managementURL ?? 'https://play.google.com/store/account/subscriptions');
    },
    async requestRefund() {
      if (Platform.OS !== 'ios') return 'unsupported';
      await Purchases.beginRefundRequestForActiveEntitlement();
      return 'started';
    },
  };
}
