import { FRIEND_PRICES } from '~/constants/island'
import type { PetFriend, PetOutfitId, PetSpecies, PetState } from '~/types/pet'
import { createInitialPetState } from '~/utils/petFactory'
import { normalizeGrowth } from '~/utils/petGrowth'
import { normalizePetPersonalityState } from '~/utils/petPersonality'
import { isPetOutfitId, isPetSpecies, normalizeStats } from '~/utils/petValidation'

// Several friends share one island, one purse and one streak, but only one is out at a time.
// The others rest: nothing about them changes until they are called again.

type Household = Pick<PetState, 'species' | 'growth' | 'friends'>

// What the next friend costs; null once everyone lives here.
export function getFriendPrice(state: Household): number | null {
  return FRIEND_PRICES[state.friends?.length ?? 0] ?? null
}

export function countFriends(state: Household): number {
  return 1 + (state.friends?.length ?? 0)
}

// The island keeps what the best grown friend earned, whoever is out.
export function getIslandLevel(state: Household): number {
  return Math.max(state.growth.level, ...(state.friends ?? []).map((friend) => friend.growth.level))
}

// Buys a place for a new friend, who comes out at once. Null when it cannot be done.
export function inviteFriend(state: PetState, species: PetSpecies, name: string, now: number): PetState | null {
  const price = getFriendPrice(state)
  if (price === null || state.island.coins < price || isMet(state, species)) return null
  const fresh = createInitialPetState(species, now, { name })

  return comeOut(
    { ...state, island: { ...state.island, coins: state.island.coins - price } },
    { ...pack(fresh, now), outfit: null },
    now,
  )
}

export function callFriend(state: PetState, species: PetSpecies, now: number): PetState | null {
  const friend = state.friends?.find((resting) => resting.species === species)

  return friend ? comeOut(state, friend, now) : null
}

function comeOut(state: PetState, friend: PetFriend, now: number): PetState {
  const { species, name, stats, growth, personality, outfit, sincePlay } = friend

  return {
    ...state,
    species,
    name,
    stats,
    growth,
    personality,
    settings: { ...state.settings, outfit: outfit as PetOutfitId | null },
    friends: [...(state.friends ?? []).filter((resting) => resting.species !== species), pack(state, now)],
    lastPlayedAt: now - sincePlay,
  }
}

function pack(state: PetState, now: number): PetFriend {
  const { species, name, stats, growth, personality, settings, lastPlayedAt } = state

  return { species, name, stats, growth, personality, outfit: settings.outfit ?? null, sincePlay: Math.max(0, now - lastPlayedAt) }
}

function isMet(state: Household, species: PetSpecies): boolean {
  return state.species === species || Boolean(state.friends?.some((friend) => friend.species === species))
}

// One of each kind, never a second of the one who is out.
export function normalizeFriends(value: unknown, out: PetSpecies, now: number): { friends?: PetFriend[] } {
  if (!Array.isArray(value)) return {}
  const met = new Set<PetSpecies>([out])
  const friends: PetFriend[] = []
  for (const raw of value as unknown[]) {
    if (typeof raw !== 'object' || raw === null) continue
    const record = raw as Record<string, unknown>
    const { species } = record
    if (!isPetSpecies(species) || met.has(species)) continue
    met.add(species)
    const sincePlay = Number(record.sincePlay)
    friends.push({
      species,
      name: (typeof record.name === 'string' && record.name.trim()) || createInitialPetState(species).name,
      stats: normalizeStats(record.stats),
      growth: normalizeGrowth(record.growth as Partial<PetFriend['growth']> | null),
      personality: normalizePetPersonalityState(record.personality, now),
      outfit: isPetOutfitId(record.outfit) ? record.outfit : null,
      sincePlay: Number.isFinite(sincePlay) ? Math.max(0, sincePlay) : 0,
    })
  }

  return friends.length ? { friends } : {}
}
