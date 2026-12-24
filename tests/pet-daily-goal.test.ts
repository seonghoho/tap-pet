import type { Ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LEVEL_UP_COINS } from '~/constants/island'
import { PET_STORAGE_VERSION } from '~/constants/pet'
import { usePetStore } from '~/composables/usePetStore'
import type { PetDailyGoalState, PetState } from '~/types/pet'
import { createInitialPetState } from '~/utils/petFactory'
import {
  ALL_GOALS_BONUS,
  DAILY_GOALS,
  GOAL_EXP,
  GOAL_SCORE,
  type GoalEvent,
  claimDailyGoalReward,
  createDailyGoal,
  getGoalIdsForDate,
  getLocalDateKey,
  progressDailyGoal,
  replaceGameGoal,
} from '~/utils/petDailyGoal'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'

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

const DAY = 86_400_000
const noon = (date: string) => new Date(`${date}T12:00:00`).getTime()

function finish(state: PetDailyGoalState): PetDailyGoalState {
  return { ...state, goals: state.goals.map((goal) => ({ ...goal, progress: DAILY_GOALS[goal.id].required })) }
}

describe('pet daily goal model', () => {
  it('deals three different goals a day, the same ones all day long', () => {
    for (let day = 0; day < 24; day += 1) {
      const now = noon('2026-05-10') + day * DAY
      const { goals } = createDailyGoal(now)
      expect(goals[0]!.id).toBe('recommended-care')
      expect(new Set(goals.map((goal) => goal.id)).size).toBe(3)
      expect(createDailyGoal(now + 3 * 3_600_000).goals).toEqual(goals)
    }
    expect(getGoalIdsForDate('2026-05-10')).not.toEqual(getGoalIdsForDate('2026-05-11'))
  })

  it('counts only what a goal asks for, and stops when it is done', () => {
    const now = noon('2026-05-10')
    const state: PetDailyGoalState = {
      dateKey: getLocalDateKey(now),
      goals: (['recommended-care', 'play-twice', 'game-score'] as const).map((id) => ({ id, progress: 0, claimedAt: null })),
    }
    const progress = (event: GoalEvent, from = state) => progressDailyGoal(from, event, now).goals.map((goal) => goal.progress)

    expect(progress({ type: 'care', action: 'feed', recommended: true })).toEqual([1, 0, 0])
    expect(progress({ type: 'care', action: 'play', recommended: false })).toEqual([0, 1, 0])
    expect(progress({ type: 'round', score: GOAL_SCORE - 1 })).toEqual([0, 0, 0])
    expect(progress({ type: 'round', score: GOAL_SCORE })).toEqual([0, 0, 1])
    expect(progressDailyGoal(state, { type: 'pat' }, now)).toBe(state)
    const done = finish(state)
    expect(progressDailyGoal(done, { type: 'care', action: 'play', recommended: true }, now)).toBe(done)
  })

  it('pays each finished goal once, and a bonus with the last one', () => {
    let state = finish(createDailyGoal(1000))
    const [first, second, third] = state.goals.map((goal) => goal.id)
    expect(claimDailyGoalReward(createDailyGoal(1000), first!)).toBeNull()

    const paid = []
    for (const id of [second!, first!, third!]) {
      const claimed = claimDailyGoalReward(state, id, 2000)!
      paid.push(claimed.reward.coins - DAILY_GOALS[id].coins)
      state = claimed.state
      expect(claimDailyGoalReward(state, id)).toBeNull()
    }
    expect(paid).toEqual([0, 0, ALL_GOALS_BONUS.coins])
  })

  it('swaps an open game goal for petting when there is no 3D', () => {
    const state: PetDailyGoalState = {
      dateKey: 'x',
      goals: (['recommended-care', 'wash-once', 'game-round'] as const).map((id) => ({ id, progress: 0, claimedAt: null })),
    }
    expect(replaceGameGoal(state).goals[2]!.id).toBe('pat-five')
    const done = finish(state)
    expect(replaceGameGoal(done)).toBe(done)
  })
})

describe('pet daily goal store behavior', () => {
  const savedStates: PetState[] = []

  beforeEach(() => {
    nuxtState.clear()
    savedStates.length = 0
    vi.useFakeTimers()
    vi.setSystemTime(1000)
    vi.stubGlobal('useLocalPetStorage', () => ({
      storageError: { value: null },
      loadPetState: () => null,
      loadPetStateWithMeta: () => ({
        state: null,
        previousLastUpdatedAt: null,
      }),
      savePetState: (state: PetState) => {
        savedStates.push(state)
      },
      clearPetState: vi.fn(),
    }))
  })

  function careOnce(store: ReturnType<typeof usePetStore>, callbacks: Array<() => void>): void {
    store.performAction(store.recommendedCareAction.value!.action)
    callbacks.shift()?.()
  }

  function openStore() {
    const callbacks: Array<() => void> = []
    const store = usePetStore({ scheduleAction: (callback) => { callbacks.push(callback) } })
    store.initializePet('cat')

    return { store, callbacks }
  }

  it('finishes the care goal and pays coins and growth once', () => {
    const { store, callbacks } = openStore()
    careOnce(store, callbacks)
    const before = store.petState.value!
    store.claimDailyGoalReward('recommended-care')
    store.claimDailyGoalReward('recommended-care')

    const { coins } = DAILY_GOALS['recommended-care']
    expect(store.petState.value!.island.coins).toBe(before.island.coins + coins)
    expect(store.petState.value!.growth.exp).toBe(before.growth.exp + GOAL_EXP)
    expect(store.dailyGoalRewardFeedback.value).toMatchObject({ kind: 'goal', coins, exp: GOAL_EXP })
  })

  it('pays yesterday\'s uncollected goal when the new day starts', () => {
    const dayOne = noon('2026-05-10')
    vi.setSystemTime(dayOne)
    const { store, callbacks } = openStore()
    careOnce(store, callbacks)
    expect(store.petState.value!.island.coins).toBe(0)

    vi.setSystemTime(dayOne + DAY)
    store.recordPat()

    expect(store.petState.value!.island.coins).toBe(DAILY_GOALS['recommended-care'].coins)
    expect(store.dailyGoalRewardFeedback.value?.kind).toBe('late')
    expect(store.petState.value!.dailyGoal.dateKey).toBe(getLocalDateKey(dayOne + DAY))
    expect(store.petState.value!.dailyGoal.goals[0]!.progress).toBe(0)
  })

  it('pays for levels gained in the mini game and says so', () => {
    const { store } = openStore()
    store.finishMiniGame(300, { coins: 20, exp: 100, affinityExp: 0 })

    expect(store.petState.value!.growth.level).toBe(2)
    expect(store.petState.value!.island.coins).toBe(20 + LEVEL_UP_COINS)
    expect(store.lastLevelUp.value).toMatchObject({ from: 1, level: 2 })
  })

  it('clears the return report when care starts', () => {
    const restoredAt = 1000 * 60 * 60
    const previousLastUpdatedAt = 1000
    const restoredState = createInitialPetState('cat', previousLastUpdatedAt)
    vi.setSystemTime(restoredAt)
    vi.stubGlobal('useLocalPetStorage', () => ({
      storageError: { value: null },
      loadPetState: () => restoredState,
      loadPetStateWithMeta: () => ({
        state: {
          ...restoredState,
          lastUpdatedAt: restoredAt,
        },
        previousLastUpdatedAt,
      }),
      savePetState: (state: PetState) => {
        savedStates.push(state)
      },
      clearPetState: vi.fn(),
    }))

    const callbacks: Array<() => void> = []
    const store = usePetStore({
      scheduleAction: (callback) => {
        callbacks.push(callback)
      },
    })

    store.restorePet()
    expect(store.returnReport.value).not.toBeNull()

    store.performAction(store.recommendedCareAction.value!.action)

    expect(store.returnReport.value).toBeNull()
  })
})

describe('pet daily goal storage migration', () => {
  it('stores current version state with a daily goal', () => {
    const state = createInitialPetState('cat', 1000)
    const stored = toStoredPetState(state, PET_STORAGE_VERSION)

    expect(stored.version).toBe(PET_STORAGE_VERSION)
    expect(stored.dailyGoal).toEqual(createDailyGoal(1000))
  })

  it('migrates version 2 stored state to include a daily goal', () => {
    const state = createInitialPetState('cat', 1000)
    const storedV2 = {
      ...toStoredPetState(state, 2),
      version: 2,
    }
    const parsed = parseStoredPetState(storedV2, 2000)

    expect(parsed?.dailyGoal).toEqual(createDailyGoal(2000))
  })

  it('keeps what was done today when a save still has the old single goal', () => {
    const now = noon('2026-05-10')
    const legacy = {
      ...toStoredPetState(createInitialPetState('cat', now), PET_STORAGE_VERSION),
      dailyGoal: { dateKey: getLocalDateKey(now), goalId: 'recommended-care', progress: 1, completedAt: now, claimedAt: now },
    }
    const goals = parseStoredPetState(legacy, now)!.dailyGoal.goals

    expect(goals).toHaveLength(3)
    expect(goals[0]).toEqual({ id: 'recommended-care', progress: 1, claimedAt: now })
  })
})
