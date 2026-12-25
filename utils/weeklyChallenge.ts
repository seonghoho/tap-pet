import { bestPossible } from '~/game/games'
import { GAME_IDS, type GameId, randomFrom } from '~/game/round'
import { getLocalDateKey } from '~/utils/petDailyGoal'

// One round everybody plays this week. It follows from the date alone, so friends can
// compare scores without a server. Weeks start on Monday.
export type WeeklyChallenge = {
  // The Monday it started on.
  key: string
  game: GameId
  seed: number
  // Counting today.
  daysLeft: number
  // The scores that earn one, two and three stars.
  goals: readonly number[]
}

export const STAR_COINS = [20, 30, 50] as const

const DAY = 86_400_000
// Shares of the best possible score: a first try, a good round, a week of practice.
const GOALS: Record<GameId, readonly number[]> = { snack: [0.3, 0.55, 0.8], rope: [0.25, 0.5, 0.7], song: [0.2, 0.4, 0.65] }

export function getWeeklyChallenge(now = Date.now()): WeeklyChallenge {
  const date = new Date(now)
  // Days since 1970 on the player's own calendar; that first day was a Thursday.
  const days = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY) + 3
  const week = Math.floor(days / 7)
  const weekday = days % 7
  const game = GAME_IDS[week % GAME_IDS.length]!
  const seed = 1 + Math.floor(randomFrom(week)() * 999_999)
  const best = bestPossible(game, seed)

  return {
    key: getLocalDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - weekday, 12).getTime()),
    game,
    seed,
    daysLeft: 7 - weekday,
    goals: GOALS[game].map((share) => Math.round((best * share) / 10) * 10),
  }
}

export function countStars(challenge: WeeklyChallenge, score: number): number {
  return challenge.goals.filter((goal) => score >= goal).length
}

export function isWeeklyRound(challenge: WeeklyChallenge, game: GameId, seed: number): boolean {
  return challenge.game === game && challenge.seed === seed
}
