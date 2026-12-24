// The rules of the snack-catching round, without any drawing. The whole round is planned
// from one seed, so two friends who share a challenge link play exactly the same rain.

export type DropKind = 'snack' | 'gold' | 'storm'
export type Drop = { id: number, kind: DropKind, x: number, speed: number, at: number }
export type FallingDrop = Drop & { y: number }
export type RoundEvent =
  | { type: 'count', left: number }
  | { type: 'go' }
  | { type: 'catch' | 'gold', x: number, points: number, combo: number }
  | { type: 'miss' | 'storm', x: number }
  | { type: 'end' }

export const ROUND_SECONDS = 30
export const LEAD_SECONDS = 3
// How far the friend can run from the middle, and how fast.
export const LANE = 1.9
const RUN_SPEED = 5.6
const SPAWN_Y = 6.8
const HEAD_Y = 1.95
const FLOOR_Y = 0.55
const REACH = 0.74
const STORM_REACH = 0.5
const DIZZY_SECONDS = 0.7
const STEP = 1 / 60

const SNACK_POINTS = 10
const GOLD_POINTS = 50
const MAX_COMBO_BONUS = 10

export function createSeed(): number {
  return 1 + Math.floor(Math.random() * 999_999)
}

// Mulberry32: tiny, and identical in every browser.
function randomFrom(seed: number): () => number {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

export function planRound(seed: number): Drop[] {
  const random = randomFrom(seed)
  const drops: Drop[] = []
  let landing = 1.4
  let x = 0
  let sinceGold = 0

  while (landing < ROUND_SECONDS - 0.2) {
    // Everything gets quicker as the round goes on.
    const heat = landing / ROUND_SECONDS
    const gap = 0.98 - heat * 0.42 + random() * 0.16
    // Never further than the friend can run in time, so a perfect round is possible.
    const stride = Math.min(gap * RUN_SPEED * 0.62, 2.6)
    let next = x + (random() * 2 - 1) * stride
    if (Math.abs(next) > LANE) next = Math.sign(next) * (2 * LANE - Math.abs(next))
    x = Math.max(-LANE, Math.min(LANE, next))
    sinceGold += 1
    const kind: DropKind = sinceGold > 6 && random() < 0.35 ? 'gold' : 'snack'
    if (kind === 'gold') sinceGold = 0
    drops.push(plan(kind, x, landing, 2.9 + heat * 1.9))

    // A grumpy cloud falls beside the snack, never on top of it.
    if (landing > 5 && random() < 0.2 + heat * 0.22) {
      const side = x > 0 ? -1 : 1
      drops.push(plan('storm', Math.max(-LANE, Math.min(LANE, x + side * (1.5 + random() * 0.9))), landing + 0.1, 2.7 + heat * 1.4))
    }
    landing += gap
  }

  return drops.sort((a, b) => a.at - b.at).map((drop, id) => ({ ...drop, id }))
}

function plan(kind: DropKind, x: number, landing: number, speed: number): Drop {
  return { id: 0, kind, x, speed, at: landing - (SPAWN_Y - HEAD_Y) / speed }
}

// The best score anyone can reach with this seed. Links claiming more are not believed.
export function perfectScore(seed: number): number {
  let combo = 0

  return planRound(seed).reduce((total, { kind }) => {
    if (kind === 'storm') return total
    combo += 1

    return total + pointsFor(kind, combo)
  }, 0)
}

function pointsFor(kind: 'snack' | 'gold', combo: number): number {
  return (kind === 'gold' ? GOLD_POINTS : SNACK_POINTS) + Math.min(combo - 1, MAX_COMBO_BONUS)
}

export class SnackRound {
  readonly drops: FallingDrop[] = []
  x = 0
  velocity = 0
  time = -LEAD_SECONDS
  score = 0
  combo = 0
  bestCombo = 0
  caught = 0
  isOver = false
  private dizzyUntil = -Infinity
  private readonly waiting: Drop[]
  private carry = 0
  private counted = LEAD_SECONDS + 1

  constructor(readonly seed: number) {
    this.waiting = planRound(seed)
  }

  get isDizzy(): boolean {
    return this.time < this.dizzyUntil
  }

  // Moves the round forward in small fixed steps, so slow machines play the same game.
  advance(seconds: number, targetX: number): RoundEvent[] {
    const events: RoundEvent[] = []
    this.carry += Math.max(0, seconds)
    while (this.carry >= STEP && !this.isOver) {
      this.carry -= STEP
      this.step(targetX, events)
    }

    return events
  }

  private step(targetX: number, events: RoundEvent[]): void {
    const before = this.time
    this.time += STEP
    if (this.time < 0) {
      const left = Math.ceil(-this.time)
      if (left < this.counted) {
        this.counted = left
        events.push({ type: 'count', left })
      }
    } else if (before < 0) {
      events.push({ type: 'go' })
    }

    const limit = RUN_SPEED * (this.isDizzy ? 0.3 : 1)
    const wanted = Math.max(-LANE, Math.min(LANE, targetX)) - this.x
    this.velocity = Math.max(-limit, Math.min(limit, wanted * 16))
    this.x += this.velocity * STEP

    while (this.waiting[0] && this.waiting[0].at <= this.time) {
      const drop = this.waiting.shift()!
      this.drops.push({ ...drop, y: SPAWN_Y - (this.time - drop.at) * drop.speed })
    }
    for (let i = this.drops.length - 1; i >= 0; i -= 1) {
      const drop = this.drops[i]!
      drop.y -= drop.speed * STEP
      const distance = Math.abs(drop.x - this.x)
      if (drop.y < HEAD_Y && drop.y > FLOOR_Y && distance < (drop.kind === 'storm' ? STORM_REACH : REACH)) {
        this.drops.splice(i, 1)
        this.take(drop, events)
      } else if (drop.y <= FLOOR_Y) {
        this.drops.splice(i, 1)
        if (drop.kind !== 'storm') {
          this.combo = 0
          events.push({ type: 'miss', x: drop.x })
        }
      }
    }

    if (this.time >= ROUND_SECONDS) {
      this.isOver = true
      this.velocity = 0
      this.drops.length = 0
      events.push({ type: 'end' })
    }
  }

  private take(drop: FallingDrop, events: RoundEvent[]): void {
    if (drop.kind === 'storm') {
      this.combo = 0
      this.dizzyUntil = this.time + DIZZY_SECONDS
      events.push({ type: 'storm', x: drop.x })
      return
    }
    this.combo += 1
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.caught += 1
    const points = pointsFor(drop.kind, this.combo)
    this.score += points
    events.push({ type: drop.kind === 'gold' ? 'gold' : 'catch', x: drop.x, points, combo: this.combo })
  }
}
