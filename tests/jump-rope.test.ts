import { describe, expect, it } from 'vitest'
import { AIR_SECONDS, LIVES, RopeRound, SWINGS, perfectRopeScore, planSwings } from '~/game/jumpRope'
import type { RoundEvent } from '~/game/round'

const SEEDS = [1, 7, 42, 1234, 77_777, 999_999]

// Taps whenever `wants` says so, once per frame at most.
function play(seed: number, wants: (round: RopeRound) => boolean, frame = 1 / 60): { round: RopeRound, events: RoundEvent[] } {
  const round = new RopeRound(seed)
  const events: RoundEvent[] = []
  while (!round.isOver) {
    if (wants(round)) round.tap()
    events.push(...round.advance(frame))
  }

  return { round, events }
}

// Aims to be at the top of the jump, or a little off it, when the rope comes by.
const aim = (off = 0) => (round: RopeRound) => {
  const wait = round.nextPass - round.time - AIR_SECONDS / 2 + off

  return round.height === 0 && wait <= 0 && wait > -0.05
}

describe('jump rope round', () => {
  it('plans the same swings for the same seed, never quicker than a jump', () => {
    expect(planSwings(42)).toEqual(planSwings(42))
    expect(planSwings(42)).not.toEqual(planSwings(43))
    for (const seed of SEEDS) for (const { gap } of planSwings(seed)) expect(gap).toBeGreaterThan(AIR_SECONDS + 0.1)
  })

  it.each(SEEDS)('is fair: seed %i can be played perfectly', (seed) => {
    const { round, events } = play(seed, aim())

    expect(round.score).toBe(perfectRopeScore(seed))
    expect(round.lives).toBe(LIVES)
    expect(events.filter((event) => event.type === 'end')).toHaveLength(1)
    expect(round.time).toBeLessThan(50)
  })

  it('forgives a jump a little early or late, for fewer points', () => {
    for (const off of [-0.12, 0.12]) {
      const { round, events } = play(42, aim(off))

      expect(round.lives).toBe(LIVES)
      expect(events.some((event) => event.type === 'perfect')).toBe(false)
      expect(round.score).toBeLessThan(perfectRopeScore(42))
    }
  })

  it('ends after three trips, without a jump and without points', () => {
    const { round, events } = play(42, () => false)

    expect(events.filter((event) => event.type === 'trip')).toHaveLength(LIVES)
    expect(round.score).toBe(0)
    expect(round.left).toBeCloseTo(1 - LIVES / SWINGS)
  })

  it('does not reward tapping wildly', () => {
    for (const seed of SEEDS) expect(play(seed, () => true).round.score).toBeLessThan(perfectRopeScore(seed) * 0.35)
  })

  it('can still be played well on a slow machine', () => {
    expect(play(42, aim(), 0.05).round.score).toBeGreaterThan(perfectRopeScore(42) * 0.5)
  })

  it('counts down first, and ignores taps until the rope moves', () => {
    const round = new RopeRound(42)
    round.tap()
    const events = round.advance(2.9)

    expect(events.map((event) => event.type)).toEqual(['count', 'count', 'count'])
    expect([round.height, round.angle]).toEqual([0, 0])
  })
})
