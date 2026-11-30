import { useMemo } from 'react';

import { tracerById, unlockContext, unlockedTracerIds, type TracerStyle } from '@/domain/tracerStyles';
import { useCanUse } from '@/services/purchases';
import { useAppState } from '@/state/store';

/** Unlocked tracer ids, derived from the player's rounds, range sessions and shots. */
export function useUnlockedTracers(): string[] {
  const rounds = useAppState((s) => s.rounds);
  const attempts = useAppState((s) => s.attempts);
  const shots = useAppState((s) => s.shots);
  const premium = useCanUse('premiumTracerStyles');
  return useMemo(
    () => unlockedTracerIds(unlockContext(rounds, attempts, shots, premium)),
    [rounds, attempts, shots, premium],
  );
}

/** The selected tracer style, falling back to Classic if it's (no longer) unlocked. */
export function useTracerStyle(): TracerStyle {
  const selected = useAppState((s) => s.preferences.tracerStyle);
  const unlocked = useUnlockedTracers();
  return tracerById(unlocked.includes(selected) ? selected : 'classic');
}
