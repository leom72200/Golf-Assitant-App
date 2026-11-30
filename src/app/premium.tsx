/**
 * The paywall: what Premium includes, the plans (prices come from the store), free trial,
 * restore purchases, and subscription management. Opened from any locked feature with
 * ?feature=<id> so it can say what the player was trying to use.
 */
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Row, Screen } from '@/components/ui';
import { annualSavingsPercent, featureInfo, freeTrialLabel, paywallFeatures, type PremiumFeature } from '@/domain/premium';
import { useTheme } from '@/hooks/use-theme';
import {
  manageSubscription,
  privacyUrl,
  purchase,
  restorePurchases,
  termsUrl,
  usePremium,
} from '@/services/purchases';

const PERIOD: Record<string, string> = { MONTHLY: 'month', ANNUAL: 'year', WEEKLY: 'week', SIX_MONTH: '6 months', THREE_MONTH: '3 months' };
const PLAN_NAME: Record<string, string> = { MONTHLY: 'Monthly', ANNUAL: 'Yearly', WEEKLY: 'Weekly', SIX_MONTH: '6 months', THREE_MONTH: '3 months', LIFETIME: 'Lifetime' };

function trialFor(pkg: PurchasesPackage): string | undefined {
  const p = pkg.product;
  return freeTrialLabel({
    freePhaseIso: p.defaultOption?.freePhase?.billingPeriod?.iso8601 ?? null,
    introPrice: p.introPrice
      ? { price: p.introPrice.price, periodNumberOfUnits: p.introPrice.periodNumberOfUnits, periodUnit: p.introPrice.periodUnit }
      : null,
  });
}

export default function PremiumScreen() {
  const theme = useTheme();
  const { feature } = useLocalSearchParams<{ feature?: PremiumFeature }>();
  const premium = usePremium();
  const features = useMemo(() => paywallFeatures(Platform.OS), []);
  const wanted = feature ? featureInfo(feature) : undefined;

  const packages = useMemo(() => {
    const all = premium.offering?.availablePackages ?? [];
    const order = ['ANNUAL', 'MONTHLY'];
    return [...all].sort((a, b) => {
      const ia = order.indexOf(a.packageType);
      const ib = order.indexOf(b.packageType);
      return (ia === -1 ? 9 : ia) - (ib === -1 ? 9 : ib);
    });
  }, [premium.offering]);
  const monthly = packages.find((p) => p.packageType === 'MONTHLY');
  const [selectedId, setSelectedId] = useState<string>();
  const selected = packages.find((p) => p.identifier === selectedId) ?? packages[0];
  const [busy, setBusy] = useState<'buy' | 'restore'>();

  const buy = async () => {
    if (!selected) return;
    setBusy('buy');
    try {
      const outcome = await purchase(selected);
      if (outcome === 'purchased') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        Alert.alert('Welcome to Premium ⭐', 'Everything is unlocked. Enjoy!', [{ text: 'Let’s go', onPress: () => router.back() }]);
      }
    } catch (e) {
      Alert.alert('Purchase didn’t go through', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(undefined);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      const ok = await restorePurchases();
      Alert.alert(ok ? 'Premium restored ⭐' : 'Nothing to restore', ok ? undefined : 'No active Premium subscription was found for this store account.');
    } catch (e) {
      Alert.alert('Couldn’t restore', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(undefined);
    }
  };

  const store = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  const selectedTrial = selected ? trialFor(selected) : undefined;
  const period = selected ? PERIOD[selected.packageType] : undefined;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Premium' }} />
      <View style={{ alignItems: 'center', gap: 4, paddingTop: 4 }}>
        <ThemedText style={{ fontSize: 44, lineHeight: 52 }}>⭐</ThemedText>
        <ThemedText type="subtitle" style={{ textAlign: 'center' }}>
          Golf Assistant Premium
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={{ textAlign: 'center' }}>
          {wanted ? `${wanted.title} is part of Premium.` : 'Get more out of every swing, range session and round.'}
        </ThemedText>
      </View>

      <Card>
        {features.map((f) => (
          <Row key={f.id} style={{ alignItems: 'flex-start' }}>
            <ThemedText style={{ fontSize: 22, width: 30 }}>{f.emoji}</ThemedText>
            <ThemedText style={{ flex: 1 }}>
              <ThemedText type="smallBold" themeColor={f.id === feature ? 'tint' : undefined}>
                {f.title}
              </ThemedText>
              {'\n'}
              <ThemedText type="small" themeColor="textSecondary">
                {f.description}
              </ThemedText>
            </ThemedText>
          </Row>
        ))}
        <ThemedText type="small" themeColor="textSecondary">
          More Premium features are on the way.
        </ThemedText>
      </Card>

      {premium.status === 'disabled' ? (
        <Card>
          <ThemedText type="smallBold">🧪 Testing build</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Payments are switched off in this build, so every Premium feature is unlocked. Nothing to buy here.
          </ThemedText>
          <Button title="Back to the app" onPress={() => router.back()} />
        </Card>
      ) : premium.status === 'loading' ? (
        <Row style={{ justifyContent: 'center' }}>
          <ActivityIndicator />
          <ThemedText type="small">Loading plans…</ThemedText>
        </Row>
      ) : premium.status === 'unavailable' ? (
        <Card>
          <ThemedText type="smallBold">Subscriptions aren’t available right now</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Check your connection and try again later.{__DEV__ && premium.problem ? `\n\nDeveloper note: ${premium.problem}` : ''}
          </ThemedText>
        </Card>
      ) : premium.isPremium ? (
        <Card>
          <ThemedText type="smallBold" themeColor="tint">
            You’re Premium ✓
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {premium.expiresAt
              ? `${premium.willRenew ? 'Renews' : 'Ends'} ${new Date(premium.expiresAt).toLocaleDateString()}.`
              : 'Thanks for supporting Golf Assistant.'}
          </ThemedText>
          <Button title="Manage subscription" variant="secondary" onPress={() => manageSubscription()} />
        </Card>
      ) : (
        <>
          {packages.length === 0 ? (
            <Card>
              <ThemedText type="small" themeColor="textSecondary">
                No plans are available in your region yet.
              </ThemedText>
            </Card>
          ) : (
            packages.map((pkg) => {
              const on = pkg.identifier === selected?.identifier;
              const save =
                pkg.packageType === 'ANNUAL' && monthly ? annualSavingsPercent(monthly.product.price, pkg.product.price) : undefined;
              const trial = trialFor(pkg);
              return (
                <Pressable
                  key={pkg.identifier}
                  onPress={() => setSelectedId(pkg.identifier)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}>
                  <Card style={{ borderWidth: 2, borderColor: on ? theme.tint : 'transparent' }}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <ThemedText type="smallBold">{PLAN_NAME[pkg.packageType] ?? pkg.product.title}</ThemedText>
                      {save ? (
                        <View style={{ backgroundColor: theme.tint, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                          <ThemedText type="smallBold" style={{ color: theme.onTint, fontSize: 12 }}>
                            Save {save}%
                          </ThemedText>
                        </View>
                      ) : null}
                    </Row>
                    <ThemedText style={{ fontSize: 20, fontWeight: 700 }}>
                      {pkg.product.priceString}
                      <ThemedText type="small" themeColor="textSecondary">
                        {PERIOD[pkg.packageType] ? ` / ${PERIOD[pkg.packageType]}` : ''}
                      </ThemedText>
                    </ThemedText>
                    {pkg.packageType === 'ANNUAL' && pkg.product.pricePerMonthString ? (
                      <ThemedText type="small" themeColor="textSecondary">
                        Just {pkg.product.pricePerMonthString} a month
                      </ThemedText>
                    ) : null}
                    {trial ? (
                      <ThemedText type="small" themeColor="tint">
                        Starts with a {trial}
                      </ThemedText>
                    ) : null}
                  </Card>
                </Pressable>
              );
            })
          )}

          <Button
            title={busy === 'buy' ? 'Processing…' : selectedTrial ? `Start ${selectedTrial}` : 'Subscribe'}
            onPress={buy}
            disabled={!selected || !!busy}
          />
          {selected ? (
            <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
              {selectedTrial ? `Free for the trial, then ${selected.product.priceString}${period ? ` per ${period}` : ''}. ` : ''}
              Renews automatically unless cancelled at least 24 hours before the end of the current period. Cancel anytime in
              your {store} subscriptions.
            </ThemedText>
          ) : null}
        </>
      )}

      {premium.status === 'ready' ? (
        <Button title={busy === 'restore' ? 'Restoring…' : 'Restore purchases'} variant="secondary" onPress={restore} disabled={!!busy} />
      ) : null}

      <Row style={{ justifyContent: 'center', gap: 20 }}>
        {termsUrl ? (
          <Pressable onPress={() => Linking.openURL(termsUrl!)}>
            <ThemedText type="small" themeColor="tint">
              Terms of use
            </ThemedText>
          </Pressable>
        ) : null}
        {privacyUrl ? (
          <Pressable onPress={() => Linking.openURL(privacyUrl!)}>
            <ThemedText type="small" themeColor="tint">
              Privacy policy
            </ThemedText>
          </Pressable>
        ) : null}
      </Row>
    </Screen>
  );
}
