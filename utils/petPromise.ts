import type { DecorId, PetPromise, PetState } from '~/types/pet'
import { getLocalDateKey } from '~/utils/petDailyGoal'
import { addCoins, getDecor } from '~/utils/petIsland'

// "Come back tomorrow": made when the housewarming gift is opened, kept from the next day on.
// Coming later than tomorrow is fine; the gift waits.
export const PROMISED_DECOR: DecorId = 'yard-pinwheel'

export type PromisedGift = { decor: DecorId } | { coins: number }

export function createPromise(now = Date.now()): PetPromise {
  return { madeOn: getLocalDateKey(now), told: false }
}

export function isPromiseReady(promise: PetPromise, now = Date.now()): boolean {
  return getLocalDateKey(now) > promise.madeOn
}

// Someone who bought it in the meantime gets its price instead.
export function getPromisedGift(state: Pick<PetState, 'island'>): PromisedGift {
  return state.island.owned.includes(PROMISED_DECOR)
    ? { coins: getDecor(PROMISED_DECOR)!.price }
    : { decor: PROMISED_DECOR }
}

// Null when nothing is waiting yet.
export function openPromisedGift(state: PetState, now = Date.now()): PetState | null {
  if (!state.promise || !isPromiseReady(state.promise, now)) return null
  const { promise: _kept, ...rest } = state
  const { island } = state
  const gift = getPromisedGift(state)
  if ('coins' in gift) return { ...rest, island: addCoins(island, gift.coins) }
  const slot = getDecor(gift.decor)!.slot

  return {
    ...rest,
    island: {
      ...island,
      owned: [...island.owned, gift.decor],
      // Whatever already stands there stays.
      placed: island.placed[slot] ? island.placed : { ...island.placed, [slot]: gift.decor },
    },
  }
}

export function normalizePromise(value: unknown): Pick<PetState, 'promise'> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const { madeOn, told } = value as Record<string, unknown>
  if (typeof madeOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(madeOn)) return {}

  return { promise: { madeOn, told: told === true } }
}
