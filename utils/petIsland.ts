import { DECOR, DECOR_SLOTS, LEVEL_UP_COINS, VISIT_COINS, type Decor } from '~/constants/island'
import type { DecorId, PetIsland } from '~/types/pet'

export function createIsland(level = 1): PetIsland {
  // Friends from before coins existed are paid for the levels they already reached.
  return { coins: getLevelUpCoins(1, level), owned: [], placed: {} }
}

export function getDecor(id: unknown): Decor | null {
  return DECOR.find((decor) => decor.id === id) ?? null
}

export function getLevelUpCoins(before: number, after: number): number {
  return Math.max(0, after - before) * LEVEL_UP_COINS
}

export function normalizeIsland(value: unknown, level: number): PetIsland {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return createIsland(level)

  const record = value as Record<string, unknown>
  const listed = Array.isArray(record.owned) ? record.owned : []
  const owned = DECOR.map((decor) => decor.id).filter((id) => listed.includes(id))
  const wanted = typeof record.placed === 'object' && record.placed !== null ? record.placed as Record<string, unknown> : {}
  const placed: PetIsland['placed'] = {}
  for (const slot of DECOR_SLOTS) {
    const decor = getDecor(wanted[slot])
    if (decor?.slot === slot && owned.includes(decor.id)) placed[slot] = decor.id
  }
  const coins = Number(record.coins)

  const giftOn = typeof record.giftOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(record.giftOn) ? { giftOn: record.giftOn } : {}

  return { coins: Number.isFinite(coins) ? Math.max(0, Math.floor(coins)) : 0, owned, placed, ...giftOn }
}

export function addCoins(island: PetIsland, coins: number): PetIsland {
  return coins > 0 ? { ...island, coins: island.coins + Math.floor(coins) } : island
}

// The first friend visited in a day has a few coins to give. Null when today's are taken.
export function takeVisitGift(island: PetIsland, today: string): PetIsland | null {
  return island.giftOn === today ? null : { ...addCoins(island, VISIT_COINS), giftOn: today }
}

// A gift goes out at once, but never in place of something its owner put there.
// (`over` names one that came by itself and may step aside.)
export function receiveDecor(island: PetIsland, id: DecorId, over?: DecorId): PetIsland {
  const { slot } = getDecor(id)!
  const standing = island.placed[slot]
  const isFree = !standing || standing === over

  return { ...island, owned: [...island.owned, id], placed: isFree ? { ...island.placed, [slot]: id } : island.placed }
}

// Buys an item and puts it on the island. Null when it is unknown, owned or too expensive.
export function buyDecor(island: PetIsland, id: DecorId): PetIsland | null {
  const decor = getDecor(id)
  if (!decor || decor.event || decor.streak || island.owned.includes(id) || island.coins < decor.price) return null

  return {
    ...island,
    coins: island.coins - decor.price,
    owned: [...island.owned, id],
    placed: { ...island.placed, [decor.slot]: id },
  }
}

// Shows an owned item, or puts it away when it is already out.
export function toggleDecor(island: PetIsland, id: DecorId): PetIsland {
  const decor = getDecor(id)
  if (!decor || !island.owned.includes(id)) return island
  const placed = { ...island.placed }
  if (placed[decor.slot] === id) delete placed[decor.slot]
  else placed[decor.slot] = id

  return { ...island, placed }
}
