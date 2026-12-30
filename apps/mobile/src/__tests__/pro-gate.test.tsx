import { it, expect, jest, beforeEach } from '@jest/globals';
import { renderHook, act } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { StoreApi } from 'zustand';

import { useProGate } from '@/features/paywall/useProGate';

jest.mock('expo-router', () => ({ router: { replace: jest.fn(), push: jest.fn() } }));
jest.mock('@/services/analytics', () => ({ analytics: { track: jest.fn() } }));
jest.mock('@/state/settings', () => {
  const { create: makeStore } = jest.requireActual<typeof import('zustand')>('zustand');
  return { useSettings: makeStore(() => ({ hasCompletedOnboarding: true })) };
});
jest.mock('@/services/entitlements', () => {
  const { create: makeStore } = jest.requireActual<typeof import('zustand')>('zustand');
  return { useEntitlementStore: makeStore(() => ({ status: { isPro: false, hadPro: false }, ready: false })) };
});

type Store = StoreApi<{ status: { isPro: boolean; hadPro: boolean }; ready: boolean }>;
const store = (jest.requireMock('@/services/entitlements') as { useEntitlementStore: Store }).useEntitlementStore;
const settings = (jest.requireMock('@/state/settings') as { useSettings: StoreApi<{ hasCompletedOnboarding: boolean }> }).useSettings;

beforeEach(() => {
  jest.mocked(router.replace).mockClear();
  store.setState({ status: { isPro: false, hadPro: false }, ready: false });
  settings.setState({ hasCompletedOnboarding: true });
});

it('renders a Pro screen for a subscriber and never opens the paywall', async () => {
  store.setState({ status: { isPro: true, hadPro: true }, ready: true });
  const { result } = await renderHook(() => useProGate('plan', 'grocery'));
  expect(result.current).toBe(true);
  expect(router.replace).not.toHaveBeenCalled();
});

it('replaces a Pro screen opened by link with the paywall once a free status is confirmed', async () => {
  const { result } = await renderHook(() => useProGate('plan', 'grocery'));
  expect(result.current).toBe(false);
  expect(router.replace).not.toHaveBeenCalled();

  await act(async () => store.setState({ ready: true }));
  expect(router.replace).toHaveBeenCalledWith({ pathname: '/paywall', params: { context: 'plan' } });
});

it('trusts the cached Pro hint until RevenueCat answers', async () => {
  store.setState({ status: { isPro: true, hadPro: false }, ready: false });
  const { result } = await renderHook(() => useProGate('plan', 'score'));
  expect(result.current).toBe(true);
  expect(router.replace).not.toHaveBeenCalled();
});

it('leaves free content alone when the gate is off', async () => {
  store.setState({ ready: true });
  const { result } = await renderHook(() => useProGate('spurt', 'puberty_guide', false));
  expect(result.current).toBe(true);
  expect(router.replace).not.toHaveBeenCalled();
});

it('sends a link opened before onboarding to the start, never to the paywall', async () => {
  settings.setState({ hasCompletedOnboarding: false });
  store.setState({ ready: true });
  const { result } = await renderHook(() => useProGate('plan', 'grocery'));
  expect(result.current).toBe(false);
  expect(router.replace).toHaveBeenCalledWith('/');
  expect(router.replace).not.toHaveBeenCalledWith(expect.objectContaining({ pathname: '/paywall' }));
});
