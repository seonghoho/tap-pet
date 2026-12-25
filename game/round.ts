// What every mini game shares: a round planned from one seed, moved forward in small fixed
// steps, telling the screen what happened. No drawing here.

export type GameId = 'snack' | 'rope' | 'song'
export const GAME_IDS: readonly GameId[] = ['snack', 'rope', 'song']

export type RoundEvent =
  | { type: 'count', left: number }
  | { type: 'go' }
  | { type: 'catch' | 'perfect' | 'gold', x: number, points: number, combo: number }
  | { type: 'miss' | 'storm', x: number }
  | { type: 'jump' | 'trip' }
  | { type: 'sing' | 'note', singer: number }
  | { type: 'listen' | 'turn' }
  | { type: 'end' }

export type RoundView = {
  readonly score: number
  readonly combo: number
  // How much of the round is still to come, from 1 down to 0.
  readonly left: number
  // Mistakes still allowed; null where nothing ends a round early.
  readonly lives: number | null
}

export const LEAD_SECONDS = 3
export const STEP = 1 / 60
const MAX_COMBO_BONUS = 10

export const comboBonus = (combo: number) => Math.min(combo - 1, MAX_COMBO_BONUS)

export function isGameId(value: unknown): value is GameId {
  return GAME_IDS.includes(value as GameId)
}

export function createSeed(): number {
  return 1 + Math.floor(Math.random() * 999_999)
}

// Mulberry32: tiny, and identical in every browser.
export function randomFrom(seed: number): () => number {
  let state = seed >>> 0

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}
