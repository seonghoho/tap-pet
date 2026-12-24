import type {
  PetAction,
  PetDailyGoal,
  PetDailyGoalId,
  PetDailyGoalReward,
  PetDailyGoalState,
} from '~/types/pet'

type GoalRule = { required: number, coins: number }

export const DAILY_GOALS: Record<PetDailyGoalId, GoalRule> = {
  'recommended-care': { required: 1, coins: 20 },
  'care-four': { required: 4, coins: 20 },
  'play-twice': { required: 2, coins: 20 },
  'wash-once': { required: 1, coins: 20 },
  'pat-five': { required: 5, coins: 20 },
  'game-round': { required: 1, coins: 20 },
  'game-twice': { required: 2, coins: 30 },
  'game-score': { required: 1, coins: 30 },
}
// One round with at least this many points meets the score goal.
export const GOAL_SCORE = 200
export const GOAL_EXP = 10
export const GOAL_AFFINITY_EXP = 2
export const ALL_GOALS_BONUS: PetDailyGoalReward = { coins: 40, exp: 20, affinityExp: 4 }

const CARE_GOALS: PetDailyGoalId[] = ['care-four', 'play-twice', 'wash-once']
const FUN_GOALS: PetDailyGoalId[] = ['pat-five', 'game-round', 'game-score', 'game-twice']
const GAME_GOALS = new Set<PetDailyGoalId>(['game-round', 'game-score', 'game-twice'])

export type GoalEvent =
  | { type: 'care', action: PetAction, recommended: boolean }
  | { type: 'pat' }
  | { type: 'round', score: number }

export function getLocalDateKey(now = Date.now()): string {
  const date = new Date(now)
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')

  return `${year}-${month}-${day}`
}

// The day's three goals. They depend only on the date, so a reload never deals new ones.
export function getGoalIdsForDate(dateKey: string): PetDailyGoalId[] {
  const parsed = Date.parse(`${dateKey}T00:00:00Z`)
  const day = Number.isFinite(parsed) ? Math.floor(parsed / 86_400_000) : 0

  return ['recommended-care', CARE_GOALS[day % CARE_GOALS.length]!, FUN_GOALS[day % FUN_GOALS.length]!]
}

export function createDailyGoal(now = Date.now()): PetDailyGoalState {
  const dateKey = getLocalDateKey(now)

  return { dateKey, goals: getGoalIdsForDate(dateKey).map((id) => ({ id, progress: 0, claimedAt: null })) }
}

export function isGoalComplete(goal: PetDailyGoal): boolean {
  return goal.progress >= DAILY_GOALS[goal.id].required
}

export function normalizeDailyGoalState(value: unknown, now = Date.now()): PetDailyGoalState {
  if (!isRecord(value)) return createDailyGoal(now)

  const dateKey = typeof value.dateKey === 'string' ? value.dateKey : getLocalDateKey(now)
  // Before there were three goals a day, the save held a single recommended-care goal.
  const stored = Array.isArray(value.goals)
    ? value.goals.filter(isRecord)
    : [{ id: 'recommended-care', progress: value.progress, claimedAt: value.claimedAt }]
  const known = stored.filter((goal): goal is Record<string, unknown> & { id: PetDailyGoalId } =>
    typeof goal.id === 'string' && Object.hasOwn(DAILY_GOALS, goal.id))
  const ids = Array.isArray(value.goals) && known.length === 3 ? known.map((goal) => goal.id) : getGoalIdsForDate(dateKey)
  const state: PetDailyGoalState = {
    dateKey,
    goals: ids.map((id) => {
      const saved = known.find((goal) => goal.id === id)

      return {
        id,
        progress: normalizeProgress(saved?.progress, DAILY_GOALS[id].required),
        claimedAt: normalizeNullableTimestamp(saved?.claimedAt),
      }
    }),
  }

  // A finished day with unpaid rewards is kept, so the store can still pay it out.
  return state.dateKey === getLocalDateKey(now) || getUnclaimedReward(state) ? state : createDailyGoal(now)
}

export function resolveDailyGoalForToday(state: PetDailyGoalState, now = Date.now()): PetDailyGoalState {
  return state.dateKey === getLocalDateKey(now) ? state : createDailyGoal(now)
}

export function progressDailyGoal(state: PetDailyGoalState, event: GoalEvent, now = Date.now()): PetDailyGoalState {
  const today = resolveDailyGoalForToday(state, now)
  if (!today.goals.some((goal) => !isGoalComplete(goal) && meets(goal.id, event))) return today

  return {
    ...today,
    goals: today.goals.map((goal) =>
      !isGoalComplete(goal) && meets(goal.id, event) ? { ...goal, progress: goal.progress + 1 } : goal),
  }
}

export function claimDailyGoalReward(
  state: PetDailyGoalState,
  id: PetDailyGoalId,
  now = Date.now(),
): { state: PetDailyGoalState, reward: PetDailyGoalReward, isAllClear: boolean } | null {
  const goal = state.goals.find((item) => item.id === id)
  if (!goal || goal.claimedAt !== null || !isGoalComplete(goal)) return null

  const goals = state.goals.map((item) => (item === goal ? { ...item, claimedAt: now } : item))
  const isAllClear = goals.every((item) => item.claimedAt !== null)
  const reward = { coins: DAILY_GOALS[id].coins, exp: GOAL_EXP, affinityExp: GOAL_AFFINITY_EXP }

  return { state: { ...state, goals }, reward: isAllClear ? sum(reward, ALL_GOALS_BONUS) : reward, isAllClear }
}

// What is finished but not collected yet, including the bonus it would unlock.
export function getUnclaimedReward(state: PetDailyGoalState): PetDailyGoalReward | null {
  let current = state
  let total: PetDailyGoalReward | null = null
  for (const { id } of state.goals) {
    const claimed = claimDailyGoalReward(current, id)
    if (!claimed) continue
    current = claimed.state
    total = total ? sum(total, claimed.reward) : claimed.reward
  }

  return total
}

// Without 3D there is no mini game, so its goal becomes petting instead.
export function replaceGameGoal(state: PetDailyGoalState): PetDailyGoalState {
  if (!state.goals.some((goal) => GAME_GOALS.has(goal.id) && !isGoalComplete(goal))) return state

  return {
    ...state,
    goals: state.goals.map((goal) =>
      GAME_GOALS.has(goal.id) && !isGoalComplete(goal) ? { id: 'pat-five', progress: 0, claimedAt: null } : goal),
  }
}

function meets(id: PetDailyGoalId, event: GoalEvent): boolean {
  if (event.type === 'pat') return id === 'pat-five'
  if (event.type === 'round') {
    return id === 'game-round' || id === 'game-twice' || (id === 'game-score' && event.score >= GOAL_SCORE)
  }

  return id === 'care-four'
    || (id === 'recommended-care' && event.recommended)
    || (id === 'play-twice' && event.action === 'play')
    || (id === 'wash-once' && event.action === 'wash')
}

function sum(a: PetDailyGoalReward, b: PetDailyGoalReward): PetDailyGoalReward {
  return { coins: a.coins + b.coins, exp: a.exp + b.exp, affinityExp: a.affinityExp + b.affinityExp }
}

function normalizeProgress(value: unknown, required: number): number {
  const progress = Number(value)

  return Number.isFinite(progress) ? Math.max(0, Math.min(required, Math.floor(progress))) : 0
}

function normalizeNullableTimestamp(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const timestamp = Number(value)

  return Number.isFinite(timestamp) ? timestamp : null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
