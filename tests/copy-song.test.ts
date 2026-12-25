import { describe, expect, it } from 'vitest'
import { SINGERS, SONG_LIVES, SONGS, SongRound, perfectSongScore, planTune } from '~/game/copySong'
import type { RoundEvent } from '~/game/round'

// Listens, then answers; `slip` says which of its taps go to the wrong singer.
function play(seed: number, slip: (tap: number) => boolean = () => false, frame = 1 / 60) {
  const round = new SongRound(seed)
  const events: RoundEvent[] = []
  let heard: number[] = []
  let taps = 0
  for (let i = 0; !round.isOver && i < 60 * 600; i += 1) {
    for (const event of round.advance(frame)) {
      events.push(event)
      if (event.type === 'listen') heard = []
      if (event.type === 'sing') heard.push(event.singer)
      if (event.type === 'turn') for (const singer of heard) round.tap(slip(taps++) ? (singer + 1) % SINGERS : singer)
    }
  }

  return { round, events }
}

describe('copy the song', () => {
  it('grows one tune, the same for everyone with the seed', () => {
    expect(planTune(42)).toEqual(planTune(42))
    expect(planTune(42)).not.toEqual(planTune(43))
    for (const seed of [1, 42, 999_999]) {
      const tune = planTune(seed)
      expect(new Set(tune).size).toBeGreaterThan(2)
      tune.forEach((singer, i) => expect(singer === tune[i - 1] && singer === tune[i - 2]).toBe(false))
    }
  })

  it('gives the best score for a perfect memory, on slow machines too', () => {
    for (const frame of [1 / 60, 0.25]) {
      const { round, events } = play(42, undefined, frame)
      expect(round.score).toBe(perfectSongScore())
      expect(events.filter(({ type }) => type === 'gold')).toHaveLength(SONGS)
      expect(events.at(-1)).toEqual({ type: 'end' })
      expect(round.time).toBeLessThan(90)
    }
  })

  it('sings the same song again after a mistake, and ends after the last one', () => {
    const once = play(42, (tap) => tap === 1)
    expect(once.round.lives).toBe(SONG_LIVES - 1)
    expect(once.round.score).toBe(perfectSongScore())
    const twice = play(42, (tap) => tap === 9)
    expect(twice.round.score).toBeLessThan(perfectSongScore())

    const never = play(42, () => true)
    expect(never.round).toMatchObject({ lives: 0, score: 0, isOver: true })
    expect(never.events.filter(({ type }) => type === 'trip')).toHaveLength(SONG_LIVES)
  })

  it('ignores taps while it sings, and ends by itself when nobody answers', () => {
    const round = new SongRound(42)
    const events: RoundEvent[] = []
    for (let i = 0; !round.isOver && i < 60 * 120; i += 1) {
      if (!round.isTurn) round.tap(i % SINGERS)
      events.push(...round.advance(1 / 60))
    }
    expect(events.some(({ type }) => type === 'note')).toBe(false)
    expect(round).toMatchObject({ isOver: true, score: 0 })
  })
})
