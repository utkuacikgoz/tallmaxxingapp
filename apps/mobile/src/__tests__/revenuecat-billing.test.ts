import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Platform } from 'react-native';
import type { PurchasesPackage, SubscriptionOption } from 'react-native-purchases';
import { createRevenueCatService } from '@/services/entitlements/revenuecat';

jest.mock('react-native-purchases', () => {
  const mockPurchases = {
    STORE_REPLACEMENT_MODE: { WITHOUT_PRORATION: 'WITHOUT_PRORATION' },
    configure: jest.fn(),
    setLogLevel: jest.fn(),
    getCustomerInfo: jest.fn(),
    getOfferings: jest.fn(),
    checkTrialOrIntroductoryPriceEligibility: jest.fn(),
    purchasePackage: jest.fn(),
    purchaseSubscriptionOption: jest.fn(),
    restorePurchases: jest.fn(),
    addCustomerInfoUpdateListener: jest.fn(),
    removeCustomerInfoUpdateListener: jest.fn(),
    showManageSubscriptions: jest.fn(),
    beginRefundRequestForActiveEntitlement: jest.fn(),
  };
  return {
    __esModule: true,
    default: mockPurchases,
    INTRO_ELIGIBILITY_STATUS: {
      INTRO_ELIGIBILITY_STATUS_UNKNOWN: 0,
      INTRO_ELIGIBILITY_STATUS_INELIGIBLE: 1,
      INTRO_ELIGIBILITY_STATUS_ELIGIBLE: 2,
      INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS: 3,
    },
    LOG_LEVEL: { WARN: 'WARN' },
    STORE_REPLACEMENT_MODE: { WITHOUT_PRORATION: 'WITHOUT_PRORATION' },
    OFFER_PAYMENT_MODE: { FREE_TRIAL: 'FREE_TRIAL' },
    RECURRENCE_MODE: { INFINITE_RECURRING: 1, FINITE_RECURRING: 2, NON_RECURRING: 3 },
    PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: 'PURCHASE_CANCELLED_ERROR', PAYMENT_PENDING_ERROR: 'PAYMENT_PENDING_ERROR' },
  };
});

type AsyncMock = jest.Mock<(...args: unknown[]) => Promise<unknown>>;
const Purchases = (jest.requireMock('react-native-purchases') as { default: unknown }).default as {
  getCustomerInfo: AsyncMock;
  getOfferings: AsyncMock;
  checkTrialOrIntroductoryPriceEligibility: AsyncMock;
  purchasePackage: AsyncMock;
  purchaseSubscriptionOption: AsyncMock;
};

const eligible = { status: 2, description: 'eligible' };
const unknown = { status: 0, description: 'unknown' };
const ineligible = { status: 1, description: 'ineligible' };

function option(id: string, props: Record<string, unknown> = {}): SubscriptionOption {
  const billingPeriod = id === 'weekly' ? { unit: 'WEEK', value: 1, iso8601: 'P1W' } : { unit: 'YEAR', value: 1, iso8601: 'P1Y' };
  const fullPricePhase = props.fullPricePhase ?? {
    billingPeriod,
    recurrenceMode: 1,
    billingCycleCount: null,
    price: { formatted: '$42.99', amountMicros: 42_990_000, currencyCode: 'USD' },
    offerPaymentMode: null,
  };
  const freePhase = props.freePhase ?? null;
  return {
    id,
    productId: 'family_annual',
    storeProductId: 'family_annual:annual',
    tags: [],
    isBasePlan: false,
    billingPeriod,
    isPrepaid: false,
    fullPricePhase,
    freePhase,
    pricingPhases: props.pricingPhases ?? (freePhase ? [freePhase, fullPricePhase] : [fullPricePhase]),
    introPhase: null,
    presentedOfferingIdentifier: 'default',
    presentedOfferingContext: null,
    installmentsInfo: null,
    ...props,
  } as unknown as SubscriptionOption;
}

function storePackage(identifier: string, props: Record<string, unknown> = {}): PurchasesPackage {
  return {
    identifier,
    packageType: 'CUSTOM',
    offeringIdentifier: 'default',
    product: {
      identifier: identifier === 'annual_trial' ? 'family_annual_trial' : identifier,
      description: '',
      title: '',
      price: 39.99,
      priceString: '$39.99',
      currencyCode: 'USD',
      subscriptionPeriod: identifier === 'annual_trial' || identifier === '$rc_annual' ? 'P1Y' : 'P1W',
      introPrice: identifier === 'annual_trial'
        ? { price: 0, priceString: 'Free', cycles: 1, period: 'P7D', periodUnit: 'DAY', periodNumberOfUnits: 7 }
        : null,
      subscriptionOptions: null,
      ...props,
    },
    presentedOfferingContext: null,
  } as unknown as PurchasesPackage;
}

function setPlatform(os: 'ios' | 'android') {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
}

function setCurrent(annual: PurchasesPackage, weekly = storePackage('$rc_weekly')) {
  Purchases.getOfferings.mockResolvedValue({
    current: {
      annual,
      weekly,
      availablePackages: [annual, weekly, storePackage('annual_trial')],
    },
  });
}

describe('RevenueCat billing (no free trial is sold)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setPlatform('ios');
    Purchases.getCustomerInfo.mockResolvedValue({ entitlements: { active: {}, all: {} }, managementURL: null });
    Purchases.checkTrialOrIntroductoryPriceEligibility.mockResolvedValue({ 'family_annual_trial': eligible });
    Purchases.purchasePackage.mockResolvedValue({ customerInfo: { entitlements: { active: {}, all: {} }, managementURL: null } });
    Purchases.purchaseSubscriptionOption.mockResolvedValue({ customerInfo: { entitlements: { active: {}, all: {} }, managementURL: null } });
  });

  it('never offers or buys a trial on iOS, even when a trial package exists in the offering', async () => {
    const regular = storePackage('$rc_annual');
    const weekly = storePackage('$rc_weekly');
    const trialPackage = storePackage('annual_trial');
    Purchases.getOfferings.mockResolvedValue({ current: { annual: regular, weekly, availablePackages: [regular, weekly, trialPackage] } });
    const service = createRevenueCatService('test-key');
    const offering = await service.getOffering();
    expect(offering).not.toHaveProperty('annualTrial');
    expect(Purchases.checkTrialOrIntroductoryPriceEligibility).not.toHaveBeenCalled();
    await service.purchase('annual');
    expect(Purchases.purchasePackage).toHaveBeenCalledWith(regular);
    expect(Purchases.purchasePackage).not.toHaveBeenCalledWith(trialPackage);
  });

  it('never buys a tagged Android trial option; purchases the annual base plan', async () => {
    setPlatform('android');
    const base = option('annual', { isBasePlan: true });
    const trial = option('annual:optin-trial', {
      tags: ['optin-trial'],
      freePhase: { billingPeriod: { unit: 'DAY', value: 7, iso8601: 'P7D' }, recurrenceMode: 2, billingCycleCount: 1, price: { formatted: 'Free', amountMicros: 0, currencyCode: 'USD' }, offerPaymentMode: 'FREE_TRIAL' },
    });
    setCurrent(storePackage('$rc_annual', { subscriptionOptions: [base, trial] }), storePackage('$rc_weekly', { subscriptionOptions: [option('weekly', { isBasePlan: true })] }));
    const service = createRevenueCatService('test-key');
    expect(await service.getOffering()).not.toHaveProperty('annualTrial');
    await service.purchase('annual');
    expect(Purchases.purchaseSubscriptionOption).toHaveBeenCalledWith(base, undefined);
    expect(Purchases.purchaseSubscriptionOption).not.toHaveBeenCalledWith(trial, expect.anything());
  });

  it('purchases only the explicit Android base plan and fails if it is missing', async () => {
    setPlatform('android');
    const base = option('annual', { isBasePlan: true });
    setCurrent(storePackage('$rc_annual', { subscriptionOptions: [base] }), storePackage('$rc_weekly', { subscriptionOptions: [option('weekly', { isBasePlan: true })] }));
    const service = createRevenueCatService('test-key');
    await service.purchase('annual');
    expect(Purchases.purchaseSubscriptionOption).toHaveBeenCalledWith(base, undefined);
    expect(Purchases.purchasePackage).not.toHaveBeenCalled();

    setCurrent(storePackage('$rc_annual', { subscriptionOptions: [] }));
    await expect(service.purchase('annual')).rejects.toThrow(/valid annual or weekly Google Play base plan/);
    expect(Purchases.purchasePackage).not.toHaveBeenCalled();
  });

  it('fails closed when plan periods do not match disclosure or a product carries an intro offer', async () => {
    const service = createRevenueCatService('test-key');
    setPlatform('ios');
    setCurrent(storePackage('$rc_annual', { subscriptionPeriod: 'P6M' }));
    await expect(service.getOffering()).rejects.toThrow(/plan periods/);

    setCurrent(storePackage('$rc_annual', { introPrice: { price: 0, priceString: 'Free', cycles: 1, period: 'P7D', periodUnit: 'DAY', periodNumberOfUnits: 7 } }));
    await expect(service.getOffering()).rejects.toThrow(/plan periods/);

    setPlatform('android');
    const annualBase = option('annual', { isBasePlan: true });
    const wrongWeeklyBase = option('weekly', { isBasePlan: true, fullPricePhase: option('annual').fullPricePhase });
    setCurrent(storePackage('$rc_annual', { subscriptionOptions: [annualBase] }), storePackage('$rc_weekly', { subscriptionOptions: [wrongWeeklyBase] }));
    await expect(service.getOffering()).rejects.toThrow(/valid annual or weekly Google Play base plan/);

    const prepaidWeeklyBase = option('weekly', { isBasePlan: true, isPrepaid: true });
    setCurrent(storePackage('$rc_annual', { subscriptionOptions: [annualBase] }), storePackage('$rc_weekly', { subscriptionOptions: [prepaidWeeklyBase] }));
    await expect(service.getOffering()).rejects.toThrow(/valid annual or weekly Google Play base plan/);
  });

  it('replaces an active Android weekly plan using its exact plan ID and the documented replacement mode', async () => {
    setPlatform('android');
    const entitlement = { productIdentifier: 'pro_weekly', productPlanIdentifier: 'weekly', periodType: 'NORMAL', willRenew: true, expirationDate: null };
    Purchases.getCustomerInfo.mockResolvedValue({ entitlements: { active: { pro: entitlement }, all: { pro: entitlement } }, managementURL: null });
    const base = option('annual', { isBasePlan: true });
    setCurrent(storePackage('$rc_annual', { subscriptionOptions: [base] }), storePackage('$rc_weekly', { subscriptionOptions: [option('weekly', { isBasePlan: true })] }));
    const service = createRevenueCatService('test-key');
    await service.purchase('annual');
    expect(Purchases.purchaseSubscriptionOption).toHaveBeenCalledWith(base, {
      oldProductIdentifier: 'pro_weekly:weekly',
      replacementMode: 'WITHOUT_PRORATION',
    });

    const qualified = { ...entitlement, productPlanIdentifier: 'pro_weekly:weekly' };
    Purchases.getCustomerInfo.mockResolvedValue({ entitlements: { active: { pro: qualified }, all: { pro: qualified } }, managementURL: null });
    await service.purchase('annual');
    expect(Purchases.purchaseSubscriptionOption).toHaveBeenLastCalledWith(base, {
      oldProductIdentifier: 'pro_weekly:weekly',
      replacementMode: 'WITHOUT_PRORATION',
    });

    const storeQualified = { ...entitlement, productIdentifier: 'pro_weekly:weekly' };
    Purchases.getCustomerInfo.mockResolvedValue({ entitlements: { active: { pro: storeQualified }, all: { pro: storeQualified } }, managementURL: null });
    await service.purchase('annual');
    expect(Purchases.purchaseSubscriptionOption).toHaveBeenLastCalledWith(base, {
      oldProductIdentifier: 'pro_weekly:weekly',
      replacementMode: 'WITHOUT_PRORATION',
    });

    const missingPlan = { ...entitlement, productPlanIdentifier: null };
    Purchases.getCustomerInfo.mockResolvedValue({ entitlements: { active: { pro: missingPlan }, all: { pro: missingPlan } }, managementURL: null });
    await expect(service.purchase('annual')).rejects.toThrow(/active subscription plan/);
    expect(Purchases.purchaseSubscriptionOption).toHaveBeenCalledTimes(3);
  });
});
