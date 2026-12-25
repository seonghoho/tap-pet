// The mini games side by side, for whatever does not care which one is being played.
import { RopeRound, perfectRopeScore } from './jumpRope'
import type { GameId } from './round'
import { SnackRound, perfectScore } from './snackCatch'

export type AnyRound = SnackRound | RopeRound

export function createRound(game: GameId, seed: number): AnyRound {
  return game === 'rope' ? new RopeRound(seed) : new SnackRound(seed)
}

export function bestPossible(game: GameId, seed: number): number {
  return game === 'rope' ? perfectRopeScore(seed) : perfectScore(seed)
}
