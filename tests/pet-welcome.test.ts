import { describe, expect, it } from 'vitest'
import { DECOR } from '~/constants/island'
import { createInitialPetState } from '~/utils/petFactory'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'
import { getWelcomeStep, openWelcomeGift, WELCOME_COINS } from '~/utils/petWelcome'

describe('the first minute', () => {
  const fresh = createInitialPetState('cat', 1000)

  it('goes from petting to caring to the gift, and lets caring come first', () => {
    expect(getWelcomeStep(fresh.welcome)).toBe('pat')
    expect(getWelcomeStep({ patted: true, cared: false })).toBe('care')
    expect(getWelcomeStep({ patted: false, cared: true })).toBe('gift')
    expect(getWelcomeStep(undefined)).toBeNull()
  })

  it('gives the gift once, and only after the first care', () => {
    expect(openWelcomeGift(fresh)).toBeNull()
    const opened = openWelcomeGift({ ...fresh, welcome: { patted: true, cared: true } })!
    expect(opened.island.coins).toBe(fresh.island.coins + WELCOME_COINS)
    expect(opened).not.toHaveProperty('welcome')
    expect(openWelcomeGift(opened)).toBeNull()
  })

  it('pays for the thing the shop opens with', () => {
    expect(DECOR.find((decor) => decor.id === 'garden-picnic')!.price).toBeLessThanOrEqual(WELCOME_COINS)
  })

  it('survives a save, and older friends never get one', () => {
    const stored = toStoredPetState({ ...fresh, welcome: { patted: true, cared: false } }, 4)
    expect(parseStoredPetState(stored, 2000)?.welcome).toEqual({ patted: true, cared: false })
    const { welcome: _none, ...older } = stored
    expect(parseStoredPetState(older, 2000)).not.toHaveProperty('welcome')
    expect(parseStoredPetState({ ...stored, welcome: 'yes' }, 2000)).not.toHaveProperty('welcome')
  })
})
