import { describe, expect, it } from 'vitest'
import { DECOR } from '~/constants/island'
import { createInitialPetState } from '~/utils/petFactory'
import { createPromise, getPromisedGift, isPromiseReady, openPromisedGift, PROMISED_DECOR } from '~/utils/petPromise'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'
import { openWelcomeGift } from '~/utils/petWelcome'

const today = new Date(2026, 0, 31, 23, 50).getTime()
const tomorrow = new Date(2026, 1, 1, 0, 5).getTime()
const nextYear = new Date(2027, 0, 1).getTime()

describe('the gift for coming back', () => {
  const settled = openWelcomeGift({ ...createInitialPetState('cat', today), welcome: { patted: true, cared: true } }, today)!

  it('is promised with the housewarming gift and ready from the next local day', () => {
    expect(settled.promise).toEqual(createPromise(today))
    expect(isPromiseReady(settled.promise!, today)).toBe(false)
    expect(isPromiseReady(settled.promise!, tomorrow)).toBe(true)
    expect(isPromiseReady(settled.promise!, nextYear)).toBe(true)
    expect(openPromisedGift(settled, today)).toBeNull()
  })

  it('stands on the island once opened, and is given once', () => {
    const opened = openPromisedGift(settled, tomorrow)!
    expect(opened.island).toMatchObject({ owned: [PROMISED_DECOR], placed: { yard: PROMISED_DECOR } })
    expect(opened).not.toHaveProperty('promise')
    expect(openPromisedGift(opened, nextYear)).toBeNull()
  })

  it('never moves what is already there, and pays coins when it was bought', () => {
    const other = { ...settled, island: { ...settled.island, owned: ['yard-snowman' as const], placed: { yard: 'yard-snowman' as const } } }
    expect(openPromisedGift(other, tomorrow)!.island).toMatchObject({ owned: ['yard-snowman', PROMISED_DECOR], placed: { yard: 'yard-snowman' } })

    const bought = { ...settled, island: { ...settled.island, owned: [PROMISED_DECOR] } }
    const { price } = DECOR.find((decor) => decor.id === PROMISED_DECOR)!
    expect(getPromisedGift(bought)).toEqual({ coins: price })
    expect(openPromisedGift(bought, tomorrow)!.island).toMatchObject({ owned: [PROMISED_DECOR], coins: settled.island.coins + price })
  })

  it('survives a save and ignores nonsense', () => {
    const stored = toStoredPetState(settled, 4)
    expect(parseStoredPetState(stored, tomorrow)?.promise).toEqual(settled.promise)
    for (const promise of ['x', { madeOn: 'soon' }, null]) expect(parseStoredPetState({ ...stored, promise }, tomorrow)).not.toHaveProperty('promise')
  })
})
