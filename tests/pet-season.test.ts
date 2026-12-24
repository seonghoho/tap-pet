import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DECOR_STAMP, SEASON_COINS, SEASON_EVENTS, SEASON_OUTFITS, SEASON_STAMPS } from '~/constants/seasons'
import { PET_STORAGE_VERSION } from '~/constants/pet'
import type { PetState } from '~/types/pet'
import { createInitialPetState } from '~/utils/petFactory'
import { getDecor } from '~/utils/petIsland'
import { canWear, getActiveSeason, normalizePetSeason, stampSeason } from '~/utils/petSeason'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'

const noon = (year: number, month: number, day: number) => new Date(year, month - 1, day, 12).getTime()
const idOn = (year: number, month: number, day: number) => getActiveSeason(noon(year, month, day))?.id ?? null

function care(state: PetState, days: number[], year = 2026) {
  return days.map((day) => {
    const stamped = stampSeason(state, noon(year, 12, day))
    state = stamped?.state ?? state

    return { state, stamps: stamped?.stamps, gift: stamped?.gift }
  })
}

describe('season calendar', () => {
  it('knows the lunar holidays of the Korean calendar', () => {
    const lunar = new Intl.DateTimeFormat('en-u-ca-dangi', { timeZone: 'UTC', month: 'numeric', day: 'numeric' })
    for (const [id, month, day] of [['seollal', '1', '1'], ['chuseok', '8', '15']]) {
      const { when } = SEASON_EVENTS.find((event) => event.id === id)!
      if (!('holiday' in when)) throw new Error('expected a moving holiday')
      for (const [year, [m, d]] of Object.entries(when.holiday)) {
        const parts = Object.fromEntries(lunar.formatToParts(Date.UTC(Number(year), m - 1, d)).map((part) => [part.type, part.value]))
        expect([parts.month, parts.day], `${id} ${year}`).toEqual([month, day])
      }
    }
  })

  it('opens on the first day, closes after the last, and never holds two events at once', () => {
    expect([idOn(2026, 11, 30), idOn(2026, 12, 1), idOn(2026, 12, 31), idOn(2027, 1, 1)]).toEqual([null, 'christmas', 'christmas', null])
    expect([idOn(2027, 1, 27), idOn(2027, 1, 28), idOn(2027, 2, 11), idOn(2027, 2, 12)]).toEqual([null, 'seollal', 'seollal', null])
    expect(getActiveSeason(noon(2026, 12, 31))).toMatchObject({ key: 'christmas-2026', daysLeft: 1 })
    expect(getActiveSeason(noon(2026, 12, 25))?.daysLeft).toBe(7)

    for (let year = 2027; year <= 2031; year += 1) {
      const seen: string[] = []
      for (let day = 0; day < 365; day += 1) {
        const id = getActiveSeason(new Date(year, 0, 1 + day, 12).getTime())?.id
        if (id && seen.at(-1) !== id) seen.push(id)
      }
      // Each once: an overlap would cut one of them short or in two.
      expect(seen).toEqual(['seollal', 'blossom', 'summer', 'chuseok', 'harvest', 'christmas'])
    }
  })

  it('has a picture of every gift', () => {
    for (const { decor, outfit, id } of SEASON_EVENTS) {
      expect(getDecor(decor)?.event).toBe(id)
      expect(existsSync(`public/ui/decor/${decor}.webp`), decor).toBe(true)
      for (const species of ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']) {
        expect(existsSync(`public/pets/dressed/${species}-${outfit}.webp`), `${species} ${outfit}`).toBe(true)
      }
    }
  })
})

describe('season stamps', () => {
  const pet = createInitialPetState('cat', noon(2026, 12, 1))

  it('gives one stamp a day, decor on the way and clothes at the end', () => {
    const days = care(pet, [1, 1, 4, 5, 9, 20, 21])

    expect(days.map((day) => day.stamps)).toEqual([1, undefined, 2, 3, 4, 5, undefined])
    expect(days[3]!.gift).toEqual({ kind: 'decor', decor: 'yard-tree' })
    expect(days[3]!.state.island).toMatchObject({ owned: ['yard-tree'], placed: { yard: 'yard-tree' } })
    expect(days[5]!.gift).toEqual({ kind: 'outfit', outfit: 'santa-hat' })
    expect(days[6]!.state.season.outfits).toEqual(['santa-hat'])
    expect(DECOR_STAMP).toBeLessThan(SEASON_STAMPS)
  })

  it('does not move what is already out on the island', () => {
    const decorated = { ...pet, island: { coins: 0, owned: ['yard-tent' as const], placed: { yard: 'yard-tent' as const } } }
    expect(care(decorated, [1, 2, 3]).at(-1)!.state.island).toEqual({ coins: 0, owned: ['yard-tent', 'yard-tree'], placed: { yard: 'yard-tent' } })
  })

  it('starts over next year and pays coins for gifts already owned', () => {
    const lastYear = care(pet, [1, 2, 3, 4, 5]).at(-1)!.state
    const again = care(lastYear, [1, 2, 3, 4, 5], 2027)

    expect(again.map((day) => day.stamps)).toEqual([1, 2, 3, 4, 5])
    expect(again.map((day) => day.gift ?? null)).toEqual([null, null, { kind: 'coins', coins: SEASON_COINS }, null, { kind: 'coins', coins: SEASON_COINS }])
    expect(again.at(-1)!.state.island.coins).toBe(lastYear.island.coins + 2 * SEASON_COINS)
  })

  it('does nothing outside an event', () => {
    expect(stampSeason(pet, noon(2026, 11, 20))).toBeNull()
  })

  it('survives saving, and old or damaged saves start clean', () => {
    const { state } = care(pet, [1, 2, 3, 4, 5]).at(-1)!
    const saved = toStoredPetState({ ...state, settings: { ...state.settings, outfit: 'santa-hat' } }, PET_STORAGE_VERSION)
    const loaded = parseStoredPetState(JSON.parse(JSON.stringify(saved)), noon(2026, 12, 5))!
    expect(loaded.season).toEqual(state.season)
    expect(loaded.settings.outfit).toBe('santa-hat')

    const { season: _, ...before } = saved
    expect(parseStoredPetState(before, noon(2026, 12, 5))!.season).toEqual({ key: null, stamps: 0, lastStampOn: null, outfits: [] })
    expect(normalizePetSeason({ key: 3, stamps: 99, lastStampOn: {}, outfits: ['crown', 'gat', 'ribbon'] })).toEqual({ key: null, stamps: SEASON_STAMPS, lastStampOn: null, outfits: ['gat'] })
  })

  it('keeps season clothes and the outfit pack apart', () => {
    expect(canWear('gat', [], true)).toBe(false)
    expect(canWear('gat', ['gat'], false)).toBe(true)
    expect(canWear('ribbon', ['gat'], false)).toBe(false)
    expect(canWear('ribbon', [], true)).toBe(true)
    expect(new Set(SEASON_OUTFITS).size).toBe(6)
  })
})
