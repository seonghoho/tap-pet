// The rules of the jump-rope round, without any drawing. The swings are planned from one
// seed, so a friend who takes the dare jumps exactly the same rope.
import { LEAD_SECONDS, type RoundEvent, type RoundView, STEP, comboBonus, randomFrom } from './round'

// `gap` is how long the rope takes to come around to the feet.
export type Swing = { gap: number, star: boolean }

export const SWINGS = 40
export const LIVES = 3
export const AIR_SECONDS = 0.5
const JUMP_HEIGHT = 0.8
// Feet lower than this when the rope comes by: a trip.
const CLEAR_HEIGHT = 0.3
// This close to the top of the jump is perfect.
const PERFECT_SECONDS = 0.075
// A short breath on the ground, so tapping wildly does not keep the friend in the air.
const REST_SECONDS = 0.07
// A tap just before landing still counts.
const EARLY_SECONDS = 0.13
const STALL_SECONDS = 1
const ENDING_SECONDS = 0.7

const JUMP_POINTS = 10
const PERFECT_POINTS = 5
const STAR_POINTS = 50

export function planSwings(seed: number): Swing[] {
  const random = randomFrom(seed)
  let sinceStar = 0

  return Array.from({ length: SWINGS }, (_, i) => {
    // Quicker and quicker, with a lazy swing now and then to catch out counting.
    const heat = i / (SWINGS - 1)
    const lazy = i > 6 && random() < 0.16
    const gap = (1.1 - heat * 0.42 + random() * 0.05) * (lazy ? 1.45 : 1)
    sinceStar += 1
    const star = sinceStar > 4 && random() < 0.4
    if (star) sinceStar = 0

    return { gap: i === 0 ? 1.5 : gap, star }
  })
}

// The best score anyone can reach with this seed. Links claiming more are not believed.
export function perfectRopeScore(seed: number): number {
  return planSwings(seed).reduce((total, { star }, i) => total + pointsFor(true, star, i + 1), 0)
}

function pointsFor(isPerfect: boolean, star: boolean, combo: number): number {
  return (isPerfect && star ? STAR_POINTS : JUMP_POINTS + (isPerfect ? PERFECT_POINTS : 0)) + comboBonus(combo)
}

export class RopeRound implements RoundView {
  time = -LEAD_SECONDS
  score = 0
  combo = 0
  lives = LIVES
  isOver = false
  private readonly swings: Swing[]
  private passed = 0
  // The swing now under way: when it left the feet, and when it is back.
  private from = 0
  private until: number
  private jumpedAt = -Infinity
  private tappedAt = -Infinity
  private endsAt = Infinity
  private carry = 0
  private counted = LEAD_SECONDS + 1

  constructor(readonly seed: number) {
    this.swings = planSwings(seed)
    this.until = this.swings[0]!.gap
  }

  get left(): number {
    return 1 - this.passed / SWINGS
  }

  // Once around, from the feet (0) over the head (half a turn) and back.
  get angle(): number {
    if (this.time <= this.from || this.endsAt < Infinity) return 0

    return Math.min(1, (this.time - this.from) / (this.until - this.from)) * Math.PI * 2
  }

  get height(): number {
    const p = (this.time - this.jumpedAt) / AIR_SECONDS

    return p > 0 && p < 1 ? JUMP_HEIGHT * 4 * p * (1 - p) : 0
  }

  // When the rope is next at the feet, in round time.
  get nextPass(): number {
    return this.until
  }

  get hasStar(): boolean {
    return this.endsAt === Infinity && Boolean(this.swings[this.passed]?.star)
  }

  get isTangled(): boolean {
    return this.time > 0 && this.time < this.from
  }

  tap(): void {
    this.tappedAt = this.time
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
    if (before < 0) events.push({ type: 'go' })

    if (this.endsAt < Infinity) {
      if (this.time < this.endsAt) return
      this.isOver = true
      events.push({ type: 'end' })
      return
    }

    const isRested = this.time >= this.jumpedAt + AIR_SECONDS + REST_SECONDS
    if (isRested && !this.isTangled && this.time - this.tappedAt < EARLY_SECONDS) {
      this.jumpedAt = this.time
      this.tappedAt = -Infinity
      events.push({ type: 'jump' })
    }
    if (this.time >= this.until) this.pass(events)
  }

  private pass(events: RoundEvent[]): void {
    const { star } = this.swings[this.passed]!
    this.passed += 1
    this.from = this.until
    if (this.height >= CLEAR_HEIGHT) {
      const isPerfect = Math.abs(this.time - this.jumpedAt - AIR_SECONDS / 2) <= PERFECT_SECONDS
      this.combo += 1
      const points = pointsFor(isPerfect, star, this.combo)
      this.score += points
      events.push({ type: isPerfect ? (star ? 'gold' : 'perfect') : 'catch', x: 0, points, combo: this.combo })
    } else {
      this.combo = 0
      this.lives -= 1
      this.from = this.time + STALL_SECONDS
      this.jumpedAt = -Infinity
      this.tappedAt = -Infinity
      events.push({ type: 'trip' })
    }
    if (this.lives === 0 || this.passed === SWINGS) this.endsAt = this.time + ENDING_SECONDS
    else this.until = this.from + this.swings[this.passed]!.gap
  }
}
