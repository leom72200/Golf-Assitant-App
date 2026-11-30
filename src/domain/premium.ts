/**
 * Golf Assistant Premium: which features are paid, and who can use them.
 *
 * The paywall has a build-level switch. With it OFF (the default, used for testing builds)
 * every feature is unlocked. With it ON, premium features need an active "premium"
 * entitlement from the app store subscription (managed through RevenueCat).
 */

/** The entitlement id configured in RevenueCat. */
export const ENTITLEMENT_ID = 'premium';

export type PremiumFeature =
  | 'practiceMode'
  | 'tracerVideoSave'
  | 'premiumTracerStyles'
  | 'playsLike'
  | 'strokesGained'
  | 'swingAnalysis'
  | 'cloudSync'
  | 'launchMonitor';

export type AppPlatform = 'ios' | 'android' | 'web' | 'windows' | 'macos';

export interface FeatureInfo {
  id: PremiumFeature;
  emoji: string;
  title: string;
  description: string;
  /** Only `available` features are shown (and sold) on the paywall. */
  status: 'available' | 'planned';
  /** Platforms where the feature works; omitted = everywhere. */
  platforms?: AppPlatform[];
}

export const PREMIUM_FEATURES: FeatureInfo[] = [
  {
    id: 'practiceMode',
    emoji: '⚡',
    title: '240 fps practice mode',
    description: 'Your phone as a sim sensor: ball speed, launch angle and carry for every shot, hands-free.',
    status: 'available',
    platforms: ['android'],
  },
  {
    id: 'tracerVideoSave',
    emoji: '🎥',
    title: 'Save Shot Tracer videos',
    description: 'Keep your best shots and save them to your gallery to share.',
    status: 'available',
  },
  {
    id: 'premiumTracerStyles',
    emoji: '🎨',
    title: 'Premium tracer styles',
    description: 'Exclusive Aurora and 24K Gold tracers, on top of the ones you earn.',
    status: 'available',
  },
  {
    id: 'playsLike',
    emoji: '🌬️',
    title: 'Plays-like distances',
    description: 'Wind, temperature and elevation adjusted yardages with club suggestions.',
    status: 'planned',
  },
  {
    id: 'strokesGained',
    emoji: '📊',
    title: 'Strokes Gained',
    description: 'See exactly where you gain and lose shots: driving, approach, short game, putting.',
    status: 'planned',
  },
  {
    id: 'swingAnalysis',
    emoji: '🏌️',
    title: 'Swing analysis',
    description: 'Tempo, posture and head movement from your swing videos.',
    status: 'planned',
  },
  {
    id: 'cloudSync',
    emoji: '☁️',
    title: 'Cloud backup & sync',
    description: 'Your rounds, shots and records on every phone.',
    status: 'planned',
  },
  {
    id: 'launchMonitor',
    emoji: '📡',
    title: 'Launch monitor connections',
    description: 'Bring in shots from compatible launch monitors.',
    status: 'planned',
  },
];

export const featureInfo = (id: PremiumFeature) => PREMIUM_FEATURES.find((f) => f.id === id)!;

export type PaywallMode = 'off' | 'on';

/** Read the build switch (EXPO_PUBLIC_PAYWALL). Anything but on/true/1 means off. */
export function parsePaywallMode(value: string | undefined | null): PaywallMode {
  return value && ['on', 'true', '1', 'yes'].includes(value.trim().toLowerCase()) ? 'on' : 'off';
}

export interface AccessState {
  mode: PaywallMode;
  isPremium: boolean;
}

/** Can the player use this feature right now? */
export function canUse(_feature: PremiumFeature, access: AccessState): boolean {
  return access.mode === 'off' || access.isPremium;
}

/** Features to list on the paywall: only ones that exist and work on this platform. */
export function paywallFeatures(platform: AppPlatform): FeatureInfo[] {
  return PREMIUM_FEATURES.filter(
    (f) => f.status === 'available' && (!f.platforms || f.platforms.includes(platform)),
  );
}

/** Percentage saved by paying yearly instead of monthly, rounded down (e.g. 33). */
export function annualSavingsPercent(monthlyPrice: number, annualPrice: number): number | undefined {
  if (!(monthlyPrice > 0) || !(annualPrice > 0)) return undefined;
  const pct = Math.floor((1 - annualPrice / (monthlyPrice * 12)) * 100);
  return pct > 0 ? pct : undefined;
}

/** "P7D" → "7-day", "P1W" → "1-week", "P1M" → "1-month", "P1Y" → "1-year". */
export function isoPeriodLabel(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  const m = /^P(\d+)([DWMY])$/i.exec(iso.trim());
  if (!m) return undefined;
  const unit = { D: 'day', W: 'week', M: 'month', Y: 'year' }[m[2].toUpperCase() as 'D' | 'W' | 'M' | 'Y'];
  return `${Number(m[1])}-${unit}`;
}

/** Simplified view of a store product's free trial, from Android or iOS fields. */
export interface TrialInfo {
  /** Android: billing period of the free phase, ISO 8601 (e.g. "P7D"). */
  freePhaseIso?: string | null;
  /** iOS: introductory offer. */
  introPrice?: { price: number; periodNumberOfUnits: number; periodUnit: string } | null;
}

/** "7-day free trial", or undefined if the product has no free trial. */
export function freeTrialLabel(t: TrialInfo): string | undefined {
  const fromAndroid = isoPeriodLabel(t.freePhaseIso);
  if (fromAndroid) return `${fromAndroid} free trial`;
  const intro = t.introPrice;
  if (intro && intro.price === 0 && intro.periodNumberOfUnits > 0) {
    const unit = intro.periodUnit.toLowerCase().replace(/s$/, '');
    return `${intro.periodNumberOfUnits}-${unit} free trial`;
  }
  return undefined;
}
