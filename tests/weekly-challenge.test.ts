import { describe, expect, it } from 'vitest'
import { bestPossible } from '~/game/games'
import { normalizeGameRecord, recordRound } from '~/utils/gameRecord'
import { countStars, getWeeklyChallenge } from '~/utils/weeklyChallenge'

const at = (month: number, day: number, hour = 12) => new Date(2026, month - 1, day, hour).getTime()

describe('weekly challenge', () => {
  it('is one round from Monday to Sunday, then the next game', () => {
    const monday = getWeeklyChallenge(at(12, 21, 0))
    expect(monday).toMatchObject({ key: '2026-12-21', daysLeft: 7 })
    expect(getWeeklyChallenge(at(12, 27, 23))).toEqual({ ...monday, daysLeft: 1 })

    const next = getWeeklyChallenge(at(12, 28, 0))
    expect(next.key).toBe('2026-12-28')
    expect(next.seed).not.toBe(monday.seed)
    expect(new Set([monday, next, getWeeklyChallenge(at(12, 14))].map(({ game }) => game)).size).toBe(3)
  })

  it('has goals that rise and can be reached', () => {
    for (let week = 0; week < 60; week += 1) {
      const { game, seed, goals } = getWeeklyChallenge(at(1, 5 + week * 7))
      expect(goals[0]).toBeGreaterThan(0)
      expect(goals[1]).toBeGreaterThan(goals[0]!)
      expect(goals[2]).toBeGreaterThan(goals[1]!)
      expect(bestPossible(game, seed)).toBeGreaterThan(goals[2]!)
    }
  })

  it('pays for each star once a week, however often it is played', () => {
    const now = at(12, 22)
    const { game, seed, goals } = getWeeklyChallenge(now)
    const first = recordRound(normalizeGameRecord(null, now), game, goals[0]!, now, seed)
    expect(first.week).toEqual({ best: goals[0], isBest: true, stars: 1, coins: 20 })
    const again = recordRound(first.record, game, goals[0]! - 10, now, seed)
    expect(again.week).toEqual({ best: goals[0], isBest: false, stars: 1, coins: 0 })
    const gold = recordRound(again.record, game, goals[2]!, now, seed)
    expect(gold.week).toEqual({ best: goals[2], isBest: true, stars: 3, coins: 80 })
    expect(countStars(getWeeklyChallenge(now), gold.record.week.best)).toBe(3)

    // Any other round leaves it alone, and Monday starts it over.
    expect(recordRound(gold.record, game, 10, now, seed + 1)).toMatchObject({ week: null, record: { week: { best: goals[2] } } })
    expect(normalizeGameRecord(gold.record, at(12, 28)).week).toEqual({ key: '2026-12-28', best: 0 })
    expect(normalizeGameRecord({ week: 'x' }, now).week.best).toBe(0)
  })
})
