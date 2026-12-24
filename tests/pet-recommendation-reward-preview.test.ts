
import type { Ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as petCare from '~/utils/petCare'
import { usePetStore } from '~/composables/usePetStore'
const nuxtState = vi.hoisted(() => new Map<string, Ref<unknown>>())

vi.mock('#app', async () => {
  const { ref } = await vi.importActual<typeof import('vue')>('vue')

  return {
    useState: <T>(key: string, init: () => T): Ref<T> => {
      if (!nuxtState.has(key)) {
        nuxtState.set(key, ref(init()) as Ref<unknown>)
      }

      return nuxtState.get(key) as Ref<T>
    },
  }
})

type CareActionRewardPreview = {
  gainedExp: number
  gainedAffinityExp: number
  rewardMultiplier: number
  wasReduced: boolean
}

function getCareActionRewardPreview(input: Parameters<typeof petCare.applyCareAction>[0]): CareActionRewardPreview {
  const preview = (petCare as unknown as {
    getCareActionRewardPreview?: (input: Parameters<typeof petCare.applyCareAction>[0]) => CareActionRewardPreview
  }).getCareActionRewardPreview

  expect(typeof preview).toBe('function')

  return preview?.(input) as CareActionRewardPreview
}

describe('pet recommendation reward preview', () => {
  beforeEach(() => {
    nuxtState.clear()
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    vi.stubGlobal('useLocalPetStorage', () => ({
      storageError: { value: null },
      loadPetState: () => null,
      savePetState: vi.fn(),
      clearPetState: vi.fn(),
    }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('previews the same rewards used by completed care actions', () => {
    const input = {
      stats: {
        fullness: 60,
        energy: 70,
        cleanliness: 80,
      },
      growth: {
        level: 1,
        exp: 0,
        affinityExp: 0,
      },
      action: 'play',
    } as const

    const preview = getCareActionRewardPreview(input)
    const result = petCare.applyCareAction(input)

    expect(preview).toEqual({
      gainedExp: result.gainedExp,
      gainedAffinityExp: result.gainedAffinityExp,
      rewardMultiplier: result.rewardMultiplier,
      wasReduced: result.wasReduced,
    })
    expect(preview).toMatchObject({
      gainedExp: 20,
      gainedAffinityExp: 14,
      rewardMultiplier: 1.1,
      wasReduced: false,
    })
  })

  it('previews reduced rewards before overcare actions', () => {
    const preview = getCareActionRewardPreview({
      stats: {
        fullness: 95,
        energy: 80,
        cleanliness: 80,
      },
      growth: {
        level: 1,
        exp: 0,
        affinityExp: 0,
      },
      action: 'feed',
    })

    expect(preview).toMatchObject({
      gainedExp: 5,
      gainedAffinityExp: 1,
      rewardMultiplier: 1.1,
      wasReduced: true,
    })
  })

  it('exposes reward preview for the current recommended care from the store', () => {
    const store = usePetStore()

    store.initializePet('cat')

    expect(store.recommendedCareAction.value?.action).toBe('feed')
    expect(store.recommendedCareRewardPreview.value).toMatchObject({
      gainedExp: 13,
      gainedAffinityExp: 2,
      rewardMultiplier: 1.1,
      wasReduced: false,
    })
  })
})
