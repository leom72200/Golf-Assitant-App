/**
 * Subscriptions through RevenueCat (Google Play Billing / Apple in-app purchase under the hood).
 *
 * Build settings (EXPO_PUBLIC_* values are baked into the app at build time):
 *   EXPO_PUBLIC_PAYWALL                 "on" to require Premium; anything else = everything unlocked
 *   EXPO_PUBLIC_REVENUECAT_ANDROID_KEY  RevenueCat public SDK key for Google Play (goog_…)
 *   EXPO_PUBLIC_REVENUECAT_IOS_KEY      RevenueCat public SDK key for the App Store (appl_…)
 *   EXPO_PUBLIC_REVENUECAT_TEST_KEY     RevenueCat Test Store key (test_…), used in Expo Go
 *
 * The keys are RevenueCat's *public* app keys, which are designed to ship inside the app.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesOffering, type PurchasesPackage } from 'react-native-purchases';

import { canUse, ENTITLEMENT_ID, parsePaywallMode, type PaywallMode, type PremiumFeature } from '@/domain/premium';

export type PurchasesStatus = 'disabled' | 'loading' | 'ready' | 'unavailable';

export interface PremiumState {
  mode: PaywallMode;
  status: PurchasesStatus;
  isPremium: boolean;
  offering?: PurchasesOffering;
  /** Active subscription details, when premium. */
  activeProductId?: string;
  willRenew?: boolean;
  expiresAt?: string | null;
  /** Why purchases are unavailable (shown in development builds). */
  problem?: string;
}

const mode = parsePaywallMode(process.env.EXPO_PUBLIC_PAYWALL);
const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

function apiKey(): string | undefined {
  const test = process.env.EXPO_PUBLIC_REVENUECAT_TEST_KEY;
  // Expo Go has no store access: only a RevenueCat Test Store key works there.
  if (isExpoGo) return test || undefined;
  const store =
    Platform.OS === 'android'
      ? process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
      : Platform.OS === 'ios'
        ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
        : undefined;
  return store || test || undefined;
}

let state: PremiumState = { mode, status: mode === 'off' ? 'disabled' : 'loading', isPremium: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<PremiumState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

function applyCustomerInfo(info: CustomerInfo) {
  const ent = info.entitlements.active[ENTITLEMENT_ID];
  set({
    isPremium: !!ent,
    activeProductId: ent?.productIdentifier,
    willRenew: ent?.willRenew,
    expiresAt: ent?.expirationDate ?? null,
  });
}

let started = false;

/** Call once at app start. Does nothing while the paywall is off. */
export async function initPurchases(): Promise<void> {
  if (started) return;
  started = true;
  if (mode === 'off') return;
  const key = apiKey();
  if (!key) {
    set({
      status: 'unavailable',
      problem: isExpoGo
        ? 'Expo Go needs EXPO_PUBLIC_REVENUECAT_TEST_KEY (a RevenueCat Test Store key).'
        : `No RevenueCat key for ${Platform.OS}. Set EXPO_PUBLIC_REVENUECAT_${Platform.OS.toUpperCase()}_KEY.`,
    });
    return;
  }
  try {
    if (__DEV__) Purchases.setLogLevel(Purchases.LOG_LEVEL.WARN);
    Purchases.configure({ apiKey: key });
    Purchases.addCustomerInfoUpdateListener(applyCustomerInfo);
    applyCustomerInfo(await Purchases.getCustomerInfo());
    await refreshOfferings();
    set({ status: 'ready' });
  } catch (e) {
    set({ status: 'unavailable', problem: e instanceof Error ? e.message : String(e) });
  }
}

export async function refreshOfferings(): Promise<void> {
  const offerings = await Purchases.getOfferings();
  set({ offering: offerings.current ?? undefined });
}

export type PurchaseOutcome = 'purchased' | 'cancelled';

export async function purchase(pkg: PurchasesPackage): Promise<PurchaseOutcome> {
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    applyCustomerInfo(customerInfo);
    return 'purchased';
  } catch (e) {
    if ((e as { userCancelled?: boolean | null }).userCancelled) return 'cancelled';
    throw e;
  }
}

/** Restore a subscription bought on another phone with the same store account. */
export async function restorePurchases(): Promise<boolean> {
  const info = await Purchases.restorePurchases();
  applyCustomerInfo(info);
  return !!info.entitlements.active[ENTITLEMENT_ID];
}

/** Open the store's subscription management page. */
export async function manageSubscription(): Promise<void> {
  try {
    await Purchases.showManageSubscriptions();
  } catch {
    await Linking.openURL(
      Platform.OS === 'ios'
        ? 'https://apps.apple.com/account/subscriptions'
        : 'https://play.google.com/store/account/subscriptions',
    );
  }
}

export function getPremiumState(): PremiumState {
  return state;
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePremium(): PremiumState {
  return useSyncExternalStore(subscribe, getPremiumState, getPremiumState);
}

/** Whether a premium feature is usable right now (always true while the paywall is off). */
export function useCanUse(feature: PremiumFeature): boolean {
  const s = usePremium();
  return canUse(feature, s);
}

export const termsUrl = process.env.EXPO_PUBLIC_TERMS_URL || undefined;
export const privacyUrl = process.env.EXPO_PUBLIC_PRIVACY_URL || undefined;
