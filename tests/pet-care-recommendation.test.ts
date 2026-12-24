
import { describe, expect, it } from 'vitest'
import { getRecommendedCareAction } from '~/utils/petCare'
import type { PetStatus, PetStats } from '~/types/pet'

describe('pet care recommendation', () => {
  it.each([
    ['hungry', 'feed'],
    ['sleepy', 'sleep'],
    ['dirty', 'wash'],
    ['bored', 'play'],
  ] as const)('recommends %s status care as %s', (status, action) => {
    const recommendation = getRecommendedCareAction({
      stats: {
        fullness: 80,
        energy: 80,
        cleanliness: 80,
      },
      status,
    })

    expect(recommendation).toMatchObject({
      action,
      reason: 'need',
      status,
    })
  })

  it.each([
    [{ fullness: 20, energy: 70, cleanliness: 80 }, 'feed', 'fullness'],
    [{ fullness: 80, energy: 20, cleanliness: 70 }, 'sleep', 'energy'],
    [{ fullness: 80, energy: 70, cleanliness: 20 }, 'wash', 'cleanliness'],
  ] as Array<[PetStats, 'feed' | 'sleep' | 'wash', keyof PetStats]>)(
    'recommends the lowest stat for stable status',
    (stats, action, statKey) => {
      const recommendation = getRecommendedCareAction({
        stats,
        status: 'happy',
      })

      expect(recommendation).toMatchObject({
        action,
        reason: 'lowest-stat',
        statKey,
        status: 'happy',
      })
    },
  )

  it('uses a stable tie-break order when stats are equal', () => {
    expect(
      getRecommendedCareAction({
        stats: {
          fullness: 50,
          energy: 50,
          cleanliness: 50,
        },
        status: 'excited',
      }),
    ).toMatchObject({
      action: 'feed',
      reason: 'lowest-stat',
      statKey: 'fullness',
    })
  })
})
