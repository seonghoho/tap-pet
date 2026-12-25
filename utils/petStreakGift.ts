import type { DecorId, PetGift, PetState, PetStreak } from '~/types/pet'
import { addCoins, receiveDecor } from '~/utils/petIsland'
import { PROMISED_DECOR } from '~/utils/petPromise'

type StreakGift = { days: number, coins: number, decor?: DecorId }

// What caring day after day brings. Each comes once per friend, and a broken streak does not
// take back or repeat any. `coins` stands in for an item its owner somehow has already.
export const STREAK_GIFTS: readonly StreakGift[] = [
  { days: 3, coins: 60 },
  { days: 7, coins: 200, decor: 'yard-swing' },
  { days: 14, coins: 200 },
  { days: 30, coins: 400, decor: 'sky-star' },
  { days: 50, coins: 500 },
  { days: 100, coins: 1000 },
]

export function getNextStreakGift(streak: PetStreak): StreakGift | null {
  return STREAK_GIFTS.find((gift) => gift.days > (streak.gifted ?? 0)) ?? null
}

// Days of care still to go, today's included when it has not happened yet.
export function getDaysToGift(gift: StreakGift, current: number): number {
  return Math.max(1, gift.days - current)
}

export function describeStreakGift(gift: StreakGift, owned: readonly DecorId[]): PetGift {
  return gift.decor && !owned.includes(gift.decor) ? { kind: 'decor', decor: gift.decor } : { kind: 'coins', coins: gift.coins }
}

// Call when a new day was added to the streak. One gift a day, so long streaks from before
// there were gifts catch up one by one.
export function giveStreakGift(state: PetState): { state: PetState, gift: PetGift } | null {
  const next = getNextStreakGift(state.streak)
  if (!next || state.streak.current < next.days) return null
  const gift = describeStreakGift(next, state.island.owned)

  return {
    gift,
    state: {
      ...state,
      streak: { ...state.streak, gifted: next.days },
      island: gift.kind === 'decor' ? receiveDecor(state.island, gift.decor, PROMISED_DECOR) : addCoins(state.island, next.coins),
    },
  }
}
