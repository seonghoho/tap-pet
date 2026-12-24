import { DECOR_STAMP, SEASON_COINS, SEASON_EVENTS, SEASON_OUTFITS, SEASON_STAMPS, type SeasonEvent } from '~/constants/seasons'
import type { PetOutfitId, PetSeason, PetSeasonGift, PetState } from '~/types/pet'
import { getLocalDateKey } from '~/utils/petDailyGoal'
import { addCoins, getDecor } from '~/utils/petIsland'

// `key` tells this year's Christmas from last year's.
export type ActiveSeason = SeasonEvent & { key: string, daysLeft: number }

export function createPetSeason(): PetSeason {
  return { key: null, stamps: 0, lastStampOn: null, outfits: [] }
}

export function normalizePetSeason(value: unknown): PetSeason {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return createPetSeason()
  const record = value as Record<string, unknown>
  const listed = Array.isArray(record.outfits) ? record.outfits : []
  const stamps = Math.floor(Number(record.stamps))

  return {
    key: typeof record.key === 'string' ? record.key : null,
    stamps: Number.isFinite(stamps) ? Math.max(0, Math.min(SEASON_STAMPS, stamps)) : 0,
    lastStampOn: typeof record.lastStampOn === 'string' ? record.lastStampOn : null,
    outfits: SEASON_OUTFITS.filter((outfit) => listed.includes(outfit)),
  }
}

export function getActiveSeason(now = Date.now()): ActiveSeason | null {
  const date = new Date(now)
  const year = date.getFullYear()
  const today = Date.UTC(year, date.getMonth(), date.getDate())
  for (const event of SEASON_EVENTS) {
    const days = daysOf(event, year)
    if (!days || today < days.first || today > days.last) continue

    return { ...event, key: `${event.id}-${year}`, daysLeft: Math.round((days.last - today) / DAY) + 1 }
  }

  return null
}

// Whole days counted in UTC, so a clock change never shortens one.
const DAY = 86_400_000

function daysOf({ when }: SeasonEvent, year: number): { first: number, last: number } | null {
  const at = ([month, day]: [number, number]) => Date.UTC(year, month - 1, day)
  if ('from' in when) return { first: at(when.from), last: at(when.to) }
  const holiday = when.holiday[year]

  return holiday ? { first: at(holiday) - when.before * DAY, last: at(holiday) + when.after * DAY } : null
}

export function getSeasonStamps(season: PetSeason, active: ActiveSeason): number {
  return season.key === active.key ? season.stamps : 0
}

// The first care of a day during an event: one stamp, and at some stamps a gift.
export function stampSeason(state: PetState, now = Date.now()): { state: PetState, stamps: number, gift: PetSeasonGift | null } | null {
  const active = getActiveSeason(now)
  if (!active) return null
  const today = getLocalDateKey(now)
  const before = getSeasonStamps(state.season, active)
  if (before >= SEASON_STAMPS || (state.season.key === active.key && state.season.lastStampOn === today)) return null

  const stamps = before + 1
  const stamped: PetState = { ...state, season: { ...state.season, key: active.key, stamps, lastStampOn: today } }
  if (stamps === DECOR_STAMP) return { stamps, ...giveDecor(stamped, active) }
  if (stamps === SEASON_STAMPS) return { stamps, ...giveOutfit(stamped, active) }

  return { state: stamped, stamps, gift: null }
}

function giveDecor(state: PetState, { decor }: ActiveSeason): { state: PetState, gift: PetSeasonGift } {
  if (state.island.owned.includes(decor)) return giveCoins(state)
  const { slot } = getDecor(decor)!

  return {
    gift: { kind: 'decor', decor },
    state: {
      ...state,
      island: {
        ...state.island,
        owned: [...state.island.owned, decor],
        // Goes out at once, but never in place of something its owner put there.
        placed: { [slot]: decor, ...state.island.placed },
      },
    },
  }
}

function giveOutfit(state: PetState, { outfit }: ActiveSeason): { state: PetState, gift: PetSeasonGift } {
  if (state.season.outfits.includes(outfit)) return giveCoins(state)

  return {
    gift: { kind: 'outfit', outfit },
    state: { ...state, season: { ...state.season, outfits: [...state.season.outfits, outfit] } },
  }
}

function giveCoins(state: PetState): { state: PetState, gift: PetSeasonGift } {
  return { gift: { kind: 'coins', coins: SEASON_COINS }, state: { ...state, island: addCoins(state.island, SEASON_COINS) } }
}

// Season clothes are earned with the friend; everything else comes with the outfit pack.
export function canWear(outfit: PetOutfitId, earned: readonly PetOutfitId[], ownsPack: boolean): boolean {
  return SEASON_OUTFITS.includes(outfit) ? earned.includes(outfit) : ownsPack
}
