import { router } from 'expo-router';
import { useEffect } from 'react';

import { analytics } from '@/services/analytics';
import { useEntitlementStore } from '@/services/entitlements';
import { useSettings } from '@/state/settings';
import type { PaywallContext } from './open';

/**
 * Pro screens can be opened by a tallsoon:// link as well as by their (gated) buttons, so each one
 * checks for itself. Someone who hasn't finished onboarding goes to the start instead, so a link
 * can never show the paywall before the first result. Until RevenueCat answers, the cached Pro hint
 * decides; once it has answered, a user without Pro gets the paywall in place of the screen.
 * Returns whether to render the screen.
 */
export function useProGate(context: PaywallContext, trigger: string, enabled = true): boolean {
  const isPro = useEntitlementStore((s) => s.status.isPro);
  const ready = useEntitlementStore((s) => s.ready);
  const onboarded = useSettings((s) => s.hasCompletedOnboarding);
  const toStart = enabled && !onboarded;
  const toPaywall = enabled && onboarded && ready && !isPro;

  useEffect(() => {
    if (toStart) {
      router.replace('/');
    } else if (toPaywall) {
      analytics.track('paywall_shown', { trigger, context });
      router.replace({ pathname: '/paywall', params: { context } });
    }
  }, [toStart, toPaywall, context, trigger]);

  return !enabled || (onboarded && isPro);
}
