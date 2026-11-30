import {
  annualSavingsPercent,
  canUse,
  freeTrialLabel,
  isoPeriodLabel,
  parsePaywallMode,
  paywallFeatures,
  PREMIUM_FEATURES,
} from '../premium';

describe('premium access', () => {
  it('unlocks everything while the paywall is off (testing builds)', () => {
    for (const f of PREMIUM_FEATURES) expect(canUse(f.id, { mode: 'off', isPremium: false })).toBe(true);
  });

  it('needs the subscription when the paywall is on', () => {
    expect(canUse('practiceMode', { mode: 'on', isPremium: false })).toBe(false);
    expect(canUse('practiceMode', { mode: 'on', isPremium: true })).toBe(true);
  });

  it('reads the build switch, defaulting to off', () => {
    expect(parsePaywallMode(undefined)).toBe('off');
    expect(parsePaywallMode('')).toBe('off');
    expect(parsePaywallMode('off')).toBe('off');
    expect(parsePaywallMode('on')).toBe('on');
    expect(parsePaywallMode(' TRUE ')).toBe('on');
  });

  it('only sells features that exist on this platform', () => {
    const android = paywallFeatures('android').map((f) => f.id);
    const ios = paywallFeatures('ios').map((f) => f.id);
    expect(android).toContain('practiceMode');
    expect(ios).not.toContain('practiceMode'); // the 240 fps camera is Android-only for now
    expect(ios).toContain('tracerVideoSave');
    // Planned features are never listed as included.
    expect([...android, ...ios]).not.toContain('strokesGained');
  });
});

describe('paywall pricing helpers', () => {
  it('works out the annual saving', () => {
    expect(annualSavingsPercent(4.99, 39.99)).toBe(33);
    expect(annualSavingsPercent(4.99, 59.88)).toBeUndefined();
    expect(annualSavingsPercent(0, 39.99)).toBeUndefined();
  });

  it('describes free trials from either store', () => {
    expect(isoPeriodLabel('P7D')).toBe('7-day');
    expect(isoPeriodLabel('P1W')).toBe('1-week');
    expect(isoPeriodLabel('nonsense')).toBeUndefined();
    expect(freeTrialLabel({ freePhaseIso: 'P7D' })).toBe('7-day free trial');
    expect(freeTrialLabel({ introPrice: { price: 0, periodNumberOfUnits: 1, periodUnit: 'WEEK' } })).toBe('1-week free trial');
    expect(freeTrialLabel({ introPrice: { price: 0.99, periodNumberOfUnits: 1, periodUnit: 'MONTH' } })).toBeUndefined();
    expect(freeTrialLabel({})).toBeUndefined();
  });
});
