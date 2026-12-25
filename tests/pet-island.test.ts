import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DECOR, DECOR_SLOTS, LEVEL_UP_COINS, VISIT_COINS } from '~/constants/island'
import { PET_STORAGE_VERSION } from '~/constants/pet'
import { decodePetBackup, encodePetBackup } from '~/utils/petBackup'
import { createInitialPetState } from '~/utils/petFactory'
import { addCoins, buyDecor, createIsland, normalizeIsland, takeVisitGift, toggleDecor } from '~/utils/petIsland'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'

const rich = { coins: 1000, owned: [], placed: {} }

describe('island decorating', () => {
  it('offers something for every place, with a picture', () => {
    for (const slot of DECOR_SLOTS) expect(DECOR.filter((decor) => decor.slot === slot).length).toBeGreaterThan(1)
    for (const { id, slot, price, event, streak } of DECOR) {
      expect(id.startsWith(`${slot}-`)).toBe(true)
      expect(price > 0).toBe(!event && !streak)
      expect(existsSync(`public/ui/decor/${id}.webp`), id).toBe(true)
    }
  })

  it('takes the price once and puts the item out', () => {
    const island = buyDecor(rich, 'garden-pond')!
    expect(island).toEqual({ coins: 760, owned: ['garden-pond'], placed: { garden: 'garden-pond' } })
    expect(buyDecor(island, 'garden-pond')).toBeNull()
    expect(buyDecor({ ...rich, coins: 239 }, 'garden-pond')).toBeNull()
  })

  it('finds a visiting gift once a day, and remembers it when saved', () => {
    const visited = takeVisitGift(rich, '2026-12-24')!
    expect(visited.coins).toBe(rich.coins + VISIT_COINS)
    expect(takeVisitGift(normalizeIsland(JSON.parse(JSON.stringify(visited)), 1), '2026-12-24')).toBeNull()
    expect(takeVisitGift(buyDecor(visited, 'yard-pinwheel')!, '2026-12-24')).toBeNull()
    expect(takeVisitGift(visited, '2026-12-25')!.coins).toBe(rich.coins + 2 * VISIT_COINS)
    expect(normalizeIsland({ ...rich, giftOn: 'tomorrow' }, 1)).not.toHaveProperty('giftOn')
  })

  it('never sells gifts', () => {
    expect(buyDecor(rich, 'yard-swing')).toBeNull()
    expect(buyDecor(rich, 'yard-tree')).toBeNull()
  })

  it('shows one item per place and can put it away', () => {
    const both = buyDecor(buyDecor(rich, 'garden-pond')!, 'garden-picnic')!
    expect(both.placed).toEqual({ garden: 'garden-picnic' })
    expect(toggleDecor(both, 'garden-pond').placed).toEqual({ garden: 'garden-pond' })
    expect(toggleDecor(both, 'garden-picnic').placed).toEqual({})
    expect(toggleDecor(both, 'sky-whale')).toBe(both)
  })

  it('cleans up a damaged save', () => {
    expect(normalizeIsland({ coins: -5, owned: ['garden-pond', 'castle'], placed: { garden: 'garden-pond', yard: 'garden-pond', sky: 'sky-whale' } }, 9))
      .toEqual({ coins: 0, owned: ['garden-pond'], placed: { garden: 'garden-pond' } })
    expect(addCoins(rich, Number.NaN)).toBe(rich)
  })

  it('welcomes friends from before coins with pay for their levels', () => {
    const { island: _, ...before } = toStoredPetState(createInitialPetState('cat', 1000), PET_STORAGE_VERSION)
    const parsed = parseStoredPetState({ ...before, growth: { level: 6, exp: 0, affinityExp: 0 } }, 2000)!

    expect(parsed.island).toEqual(createIsland(6))
    expect(parsed.island.coins).toBe(5 * LEVEL_UP_COINS)
  })

  it('moves to another browser with the backup code', () => {
    const state = { ...createInitialPetState('cat', 1000), island: buyDecor(rich, 'sky-whale')! }

    expect(decodePetBackup(encodePetBackup(state), 1000)?.island).toEqual(state.island)
  })
})
