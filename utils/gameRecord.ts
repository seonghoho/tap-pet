import { ROUND_COINS_MAX } from '~/constants/island'
import { getLocalDateKey } from '~/utils/petDailyGoal'

// The player's snack-catching record. Kept apart from the pet, so a new friend does not
// wipe a hard-won best score.
export type GameRecord = { best: number, dateKey: string, rewarded: number }

export const GAME_RECORD_KEY = 'tab-pet:snack-catch'
// Play as often as you like; only the first rounds of the day also help the pet grow.
export const REWARDED_ROUNDS_PER_DAY = 3
const MAX_ROUND_EXP = 15
const ROUND_AFFINITY_EXP = 4

export function normalizeGameRecord(value: unknown, now = Date.now()): GameRecord {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<GameRecord>
  const today = getLocalDateKey(now)

  return {
    best: wholeNumber(raw.best),
    dateKey: today,
    rewarded: raw.dateKey === today ? wholeNumber(raw.rewarded) : 0,
  }
}

export function recordRound(record: GameRecord, score: number, now = Date.now()): {
  record: GameRecord
  isBest: boolean
  exp: number
  affinityExp: number
  coins: number
} {
  const current = normalizeGameRecord(record, now)
  const isRewarded = score > 0 && current.rewarded < REWARDED_ROUNDS_PER_DAY

  return {
    record: { ...current, best: Math.max(current.best, score), rewarded: current.rewarded + (isRewarded ? 1 : 0) },
    isBest: score > current.best,
    exp: isRewarded ? Math.min(MAX_ROUND_EXP, Math.max(3, Math.round(score / 30))) : 0,
    affinityExp: isRewarded ? ROUND_AFFINITY_EXP : 0,
    coins: isRewarded ? Math.min(ROUND_COINS_MAX, Math.max(5, Math.round(score / 12))) : 0,
  }
}

function wholeNumber(value: unknown): number {
  const number = Number(value)

  return Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0
}
