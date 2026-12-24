import { NEED_THRESHOLDS } from '~/constants/pet'
import { clampStat } from '~/utils/petValidation'

// Boredom has no stat of its own; this reads the time since the last game as a 0–100 gauge
// that dips under 30 exactly when the pet starts saying it is bored.
export function getFunLevel(lastPlayedAt: number, now: number): number {
  const elapsed = Math.max(0, now - lastPlayedAt)

  return clampStat(100 - (elapsed / NEED_THRESHOLDS.boredAfterMs) * 70)
}
