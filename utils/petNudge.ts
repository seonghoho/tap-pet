import type { PetState, PetStatus } from '~/types/pet'
import { petNeedsCare } from '~/utils/petArt'
import { applyOfflineDecay } from '~/utils/petDecay'
import { getPetStatus } from '~/utils/petStatus'

const HOUR = 3_600_000
const STEP = HOUR / 2
const LATEST = 24 * HOUR
// Someone who just left does not want to be called straight back.
const SOONEST = 3 * HOUR
const WAKES_AT = 9
const SLEEPS_AT = 22

export type Nudge = { at: number, status: PetStatus }

// When a friend left alone from now on should next call its person, and why. It waits until it
// is hungry, tired or dirty; being a little bored is not worth a phone buzzing. Never at night.
export function planNudge(state: Pick<PetState, 'stats' | 'lastUpdatedAt'>, now: number): Nudge {
  // Asking as if it had just played leaves boredom out.
  const statusAt = (at: number) => getPetStatus(applyOfflineDecay(state.stats, state.lastUpdatedAt, at), at, at)
  let at = now + SOONEST
  while (at < now + LATEST && !petNeedsCare(statusAt(at))) at += STEP
  at = toDaytime(at)
  const status = statusAt(at)

  return { at, status: petNeedsCare(status) ? status : 'bored' }
}

function toDaytime(at: number): number {
  const date = new Date(at)
  const hour = date.getHours()
  if (hour >= WAKES_AT && hour < SLEEPS_AT) return at
  if (hour >= SLEEPS_AT) date.setDate(date.getDate() + 1)
  date.setHours(WAKES_AT, 0, 0, 0)

  return date.getTime()
}
