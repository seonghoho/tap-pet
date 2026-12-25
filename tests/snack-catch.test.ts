import { describe, expect, it } from 'vitest'
import { LEAD_SECONDS, type RoundEvent } from '~/game/round'
import { LANE, ROUND_SECONDS, SnackRound, perfectScore, planRound } from '~/game/snackCatch'

// Runs to whichever snack lands next, and steps aside for storm clouds.
function play(seed: number, frame = 1 / 60, lazy = false): { round: SnackRound, events: RoundEvent[] } {
  const round = new SnackRound(seed)
  const events: RoundEvent[] = []
  while (!round.isOver) {
    const next = round.drops
      .filter((drop) => drop.kind !== 'storm')
      .sort((a, b) => a.y / a.speed - b.y / b.speed)[0]
    events.push(...round.advance(frame, lazy ? 0 : next?.x ?? round.x))
  }

  return { round, events }
}

const SEEDS = [1, 7, 42, 1234, 77_777, 999_999]

describe('snack catching round', () => {
  it('plans the same rain for the same seed, and another one for another seed', () => {
    expect(planRound(42)).toEqual(planRound(42))
    expect(planRound(42)).not.toEqual(planRound(43))
  })

  it.each(SEEDS)('is fair: seed %i can be played nearly perfectly', (seed) => {
    const { round } = play(seed)

    expect(round.score).toBeGreaterThan(perfectScore(seed) * 0.75)
    expect(round.score).toBeLessThanOrEqual(perfectScore(seed))
  })

  it('rewards moving: standing still scores far less', () => {
    for (const seed of SEEDS) expect(play(seed, 1 / 60, true).round.score).toBeLessThan(play(seed).round.score * 0.6)
  })

  it('keeps every drop inside the lane and inside the round', () => {
    for (const seed of SEEDS) {
      for (const drop of planRound(seed)) {
        expect(Math.abs(drop.x)).toBeLessThanOrEqual(LANE)
        expect(drop.at).toBeGreaterThan(-LEAD_SECONDS)
        expect(drop.at).toBeLessThan(ROUND_SECONDS)
      }
    }
  })

  it('counts down, starts, and ends exactly once', () => {
    const { events, round } = play(42)

    expect(events.filter((event) => event.type === 'count').map((event) => 'left' in event && event.left)).toEqual([3, 2, 1])
    expect(events.filter((event) => event.type === 'go')).toHaveLength(1)
    expect(events.filter((event) => event.type === 'end')).toHaveLength(1)
    expect(round.time).toBeCloseTo(ROUND_SECONDS, 1)
  })

  it('lasts as long and scores about the same on a slow machine', () => {
    const slow = play(42, 0.2)

    expect(slow.round.time).toBeCloseTo(ROUND_SECONDS, 1)
    expect(slow.round.score).toBeGreaterThan(perfectScore(42) * 0.45)
  })

  it('breaks the combo on a miss', () => {
    const round = new SnackRound(42)
    let last = 0
    while (!round.isOver) {
      for (const event of round.advance(1 / 60, 0)) {
        if (event.type === 'miss') expect(round.combo).toBe(0)
        if (event.type === 'catch') last = event.combo
      }
    }
    expect(last).toBeGreaterThan(0)
  })
})
