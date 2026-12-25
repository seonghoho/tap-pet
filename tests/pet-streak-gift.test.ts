import { describe, expect, it } from 'vitest'
import { DECOR } from '~/constants/island'
import type { PetState } from '~/types/pet'
import { createInitialPetState } from '~/utils/petFactory'
import { normalizePetStreak, recordStreakCare } from '~/utils/petStreak'
import { describeStreakGift, getDaysToGift, getNextStreakGift, giveStreakGift, STREAK_GIFTS } from '~/utils/petStreakGift'

const DAY = 86_400_000
const START = new Date(2026, 2, 2, 12).getTime()

function care(state: PetState, days: number[]) {
  return days.map((day) => {
    state = { ...state, streak: recordStreakCare(state.streak, START + day * DAY) }
    const given = giveStreakGift(state)
    state = given?.state ?? state

    return { state, gift: given?.gift ?? null }
  })
}
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)

describe('gifts for caring day after day', () => {
  const pet = createInitialPetState('cat', START)

  it('come on days 3, 7, 14, 30, 50 and 100', () => {
    const days = care(pet, range(1, 101))
    expect(days.flatMap(({ gift }, i) => (gift ? [i + 1] : []))).toEqual([3, 7, 14, 30, 50, 100])
    expect(days[6]!.gift).toEqual({ kind: 'decor', decor: 'yard-swing' })
    expect(days[29]!.state.island.placed).toMatchObject({ yard: 'yard-swing', sky: 'sky-star' })
    expect(getNextStreakGift(days.at(-1)!.state.streak)).toBeNull()
  })

  it('come once, even when the streak breaks and starts again', () => {
    const [,, third] = care(pet, [1, 2, 3])
    const again = care(third!.state, range(10, 16))
    expect(again.map(({ gift }) => gift?.kind ?? null)).toEqual([null, null, null, null, null, null, 'decor'])
  })

  it('catch up one a day for streaks from before there were gifts', () => {
    const long = { ...pet, streak: recordStreakCare({ current: 19, best: 19, lastCareDateKey: null }, START) }
    const old = { ...long, streak: { ...long.streak, current: 20 } }
    expect(care(old, [1, 2, 3, 4]).map(({ gift }) => gift?.kind ?? null)).toEqual(['coins', 'decor', 'coins', null])
  })

  it('take the place of the promised pinwheel, but never of something chosen', () => {
    const week = (yard: 'yard-pinwheel' | 'yard-tent') =>
      care({ ...pet, island: { coins: 0, owned: [yard], placed: { yard } } }, range(1, 7)).at(-1)!.state.island
    expect(week('yard-pinwheel').placed.yard).toBe('yard-swing')
    expect(week('yard-tent')).toMatchObject({ owned: ['yard-tent', 'yard-swing'], placed: { yard: 'yard-tent' } })
  })

  it('agree with the shop and turn into coins when already owned', () => {
    for (const { days, decor } of STREAK_GIFTS) if (decor) expect(DECOR.find(({ id }) => id === decor)!.streak).toBe(days)
    expect(describeStreakGift(STREAK_GIFTS[1]!, ['yard-swing'])).toEqual({ kind: 'coins', coins: 200 })
    expect(getDaysToGift(STREAK_GIFTS[1]!, 5)).toBe(2)
  })

  it('are remembered in the save', () => {
    const saved = care(pet, range(1, 7)).at(-1)!.state.streak
    expect(normalizePetStreak(JSON.parse(JSON.stringify(saved)))).toEqual({ ...saved, gifted: 7 })
  })
})
