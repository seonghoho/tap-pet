// The rules of the copy-the-song round, without any drawing. Four singers sing a tune that
// grows by one note each time; the player taps it back. The tune is planned from one seed,
// so a friend who takes the dare hears exactly the same one.
import { LEAD_SECONDS, type RoundEvent, type RoundView, STEP, randomFrom } from './round'

export const SINGERS = 4
export const SONG_LIVES = 3
const FIRST_LENGTH = 3
export const SONGS = 10
const LONGEST = FIRST_LENGTH + SONGS - 1

const NOTE_POINTS = 10
const STREAK_POINTS = 5
// Seconds from one sung note to the next: a little quicker as the songs get longer.
const SLOW_GAP = 0.66
const QUICK_GAP = 0.44
const BREATH_SECONDS = 0.95
const STALL_SECONDS = 1.3
// Nobody is hurried, but a phone put down should not keep the round open for ever.
export const PATIENCE_SECONDS = 8
const ENDING_SECONDS = 0.9

export function planTune(seed: number): number[] {
  const random = randomFrom(seed)
  const tune: number[] = []
  while (tune.length < LONGEST) {
    const singer = Math.floor(random() * SINGERS)
    // Three in a row from one singer is hard to count and dull to hear.
    if (tune.at(-1) === singer && tune.at(-2) === singer) continue
    tune.push(singer)
  }

  return tune
}

const pointsFor = (length: number, streak: number) => length * NOTE_POINTS + (streak - 1) * STREAK_POINTS

// The best score anyone can reach; the same for every seed.
export function perfectSongScore(): number {
  return Array.from({ length: SONGS }, (_, i) => pointsFor(FIRST_LENGTH + i, i + 1)).reduce((total, points) => total + points, 0)
}

export class SongRound implements RoundView {
  time = -LEAD_SECONDS
  score = 0
  combo = 0
  lives = SONG_LIVES
  isOver = false
  // True while the player may tap.
  isTurn = false
  private readonly tune: number[]
  private song = 0
  // The next note, to be sung or to be tapped.
  private at = 0
  // When the next note is sung, or when patience runs out.
  private next = 0.5
  private endsAt = Infinity
  private readonly taps: number[] = []
  private carry = 0
  private counted = LEAD_SECONDS + 1

  constructor(readonly seed: number) {
    this.tune = planTune(seed)
  }

  get left(): number {
    return 1 - this.song / SONGS
  }

  private get length(): number {
    return FIRST_LENGTH + this.song
  }

  tap(singer: number): void {
    if (this.isTurn) this.taps.push(singer)
  }

  advance(seconds: number): RoundEvent[] {
    const events: RoundEvent[] = []
    this.carry += Math.max(0, seconds)
    while (this.carry >= STEP && !this.isOver) {
      this.carry -= STEP
      this.step(events)
    }

    return events
  }

  private step(events: RoundEvent[]): void {
    const before = this.time
    this.time += STEP
    if (this.time < 0) {
      const left = Math.ceil(-this.time)
      if (left < this.counted) {
        this.counted = left
        events.push({ type: 'count', left })
      }
      return
    }
    if (before < 0) events.push({ type: 'go' }, { type: 'listen' })

    if (this.endsAt < Infinity) {
      if (this.time < this.endsAt) return
      this.isOver = true
      events.push({ type: 'end' })
    } else if (this.isTurn) this.answer(events)
    else if (this.time >= this.next) this.sing(events)
  }

  private sing(events: RoundEvent[]): void {
    if (this.at === this.length) {
      this.at = 0
      this.isTurn = true
      this.next = this.time + PATIENCE_SECONDS
      events.push({ type: 'turn' })
      return
    }
    if (this.at === 0 && this.time > 1) events.push({ type: 'listen' })
    events.push({ type: 'sing', singer: this.tune[this.at]! })
    this.at += 1
    this.next = this.time + SLOW_GAP - (SLOW_GAP - QUICK_GAP) * (this.song / (SONGS - 1))
  }

  private answer(events: RoundEvent[]): void {
    const singer = this.taps.shift()
    if (singer === undefined) {
      if (this.time >= this.next) this.fail(events)
      return
    }
    if (singer !== this.tune[this.at]) {
      this.fail(events)
      return
    }
    events.push({ type: 'note', singer })
    this.at += 1
    this.next = this.time + PATIENCE_SECONDS
    if (this.at < this.length) return

    this.combo += 1
    const points = pointsFor(this.length, this.combo)
    this.score += points
    events.push({ type: 'gold', x: 0, points, combo: this.combo })
    this.song += 1
    this.rest(BREATH_SECONDS)
    if (this.song === SONGS) this.endsAt = this.time + ENDING_SECONDS
  }

  // The same song again, from its first note.
  private fail(events: RoundEvent[]): void {
    this.combo = 0
    this.lives -= 1
    this.rest(STALL_SECONDS)
    events.push({ type: 'trip' })
    if (this.lives === 0) this.endsAt = this.time + ENDING_SECONDS
  }

  private rest(seconds: number): void {
    this.isTurn = false
    this.taps.length = 0
    this.at = 0
    this.next = this.time + seconds
  }
}
