// The mini games side by side, for whatever does not care which one is being played.
import { SongRound, perfectSongScore } from './copySong'
import { RopeRound, perfectRopeScore } from './jumpRope'
import type { GameId } from './round'
import { SnackRound, perfectScore } from './snackCatch'

export type AnyRound = SnackRound | RopeRound | SongRound

const GAMES: Record<GameId, { create: (seed: number) => AnyRound, bestPossible: (seed: number) => number }> = {
  snack: { create: (seed) => new SnackRound(seed), bestPossible: perfectScore },
  rope: { create: (seed) => new RopeRound(seed), bestPossible: perfectRopeScore },
  song: { create: (seed) => new SongRound(seed), bestPossible: perfectSongScore },
}

export function createRound(game: GameId, seed: number): AnyRound {
  return GAMES[game].create(seed)
}

export function bestPossible(game: GameId, seed: number): number {
  return GAMES[game].bestPossible(seed)
}
