import { describe, expect, it } from 'vitest'
import { getSuggestedName, isSuggestedName } from '~/constants/petNames'
import { REWARDED_ROUNDS_PER_DAY, normalizeGameRecord, recordRound } from '~/utils/gameRecord'

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date(2026, 0, 10, 12).getTime()

describe('game record', () => {
  it('keeps the best score and says when it was beaten', () => {
    const first = recordRound(normalizeGameRecord(null, NOW), 'snack', 300, NOW)
    const worse = recordRound(first.record, 'snack', 120, NOW)

    expect(first.isBest).toBe(true)
    expect(worse.isBest).toBe(false)
    expect(worse.record.best).toBe(300)
  })

  it('helps the pet grow only for the first rounds of a day', () => {
    let record = normalizeGameRecord(null, NOW)
    for (let i = 0; i < REWARDED_ROUNDS_PER_DAY; i += 1) {
      const result = recordRound(record, 'snack', 400, NOW)
      expect(result.exp).toBeGreaterThan(0)
      record = result.record
    }

    expect(recordRound(record, 'snack', 400, NOW).exp).toBe(0)
    expect(recordRound(record, 'snack', 400, NOW + DAY).exp).toBeGreaterThan(0)
  })

  it('keeps a best score per game, and shares the rewards of the day between them', () => {
    // Saved before there was a second game.
    let record = normalizeGameRecord({ best: 300, dateKey: '2026-01-10', rewarded: 2 }, NOW)
    expect(record).toMatchObject({ ropeBest: 0, last: 'snack' })
    const rope = recordRound(record, 'rope', 120, NOW)
    record = rope.record

    expect(rope.isBest).toBe(true)
    expect(rope.exp).toBeGreaterThan(0)
    expect(record).toMatchObject({ best: 300, ropeBest: 120, last: 'rope', rewarded: 3 })
    expect(recordRound(record, 'snack', 200, NOW)).toMatchObject({ isBest: false, exp: 0 })
    expect(recordRound(record, 'song', 90, NOW).record).toMatchObject({ best: 300, ropeBest: 120, songBest: 90, last: 'song' })
    expect(normalizeGameRecord({ last: 'chess' }, NOW).last).toBe('snack')
  })

  it('caps the reward, gives none for an empty round, and survives junk', () => {
    expect(recordRound(normalizeGameRecord(null, NOW), 'snack', 99_999, NOW).exp).toBe(15)
    expect(recordRound(normalizeGameRecord(null, NOW), 'snack', 0, NOW)).toMatchObject({ exp: 0, isBest: false })
    expect(normalizeGameRecord({ best: 'x', rewarded: -4 }, NOW)).toMatchObject({ best: 0, rewarded: 0 })
  })
})

describe('suggested names', () => {
  it('fit the name field and follow the language', () => {
    for (const locale of ['ko', 'en', 'ja'] as const) {
      expect(getSuggestedName('cat', locale).length).toBeLessThanOrEqual(12)
      expect(isSuggestedName(getSuggestedName('dog', locale), 'dog')).toBe(true)
    }
    expect(getSuggestedName('cat', 'en')).toMatch(/^[A-Za-z]+$/)
    expect(isSuggestedName('Rex', 'dog')).toBe(false)
  })
})
