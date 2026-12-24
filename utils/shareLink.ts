import { perfectScore } from '~/game/snackCatch'
import type { PetSpecies } from '~/types/pet'
import { isPetSpecies } from '~/utils/petValidation'

// Every shared friend card carries a link back here, so whoever sees the card can
// adopt the same kind of friend. The UTM tags let PostHog pageviews attribute visits.
export const SHARE_REF = 'share'

export function buildShareUrl(origin: string, species: PetSpecies): string {
  const url = new URL('/', origin)
  url.searchParams.set('ref', SHARE_REF)
  url.searchParams.set('pet', species)
  url.searchParams.set('utm_source', 'friend_card')
  url.searchParams.set('utm_medium', 'share')

  return url.toString()
}

// Host shown on the card image, e.g. "tap-pet.seonghoho.com".
export function shareHost(origin: string): string {
  try {
    return new URL(origin).host
  } catch {
    return ''
  }
}

// The species a friend invited us with, or null when this is not an invite visit.
export function readInviteSpecies(search: string): PetSpecies | null {
  const params = new URLSearchParams(search)
  if (params.get('ref') !== SHARE_REF) return null

  const species = params.get('pet')

  return isPetSpecies(species) ? species : null
}

export type Challenge = { seed: number, score: number, name: string }

// A dare: the link carries the round's seed, so the friend catches the very same snacks.
export function buildChallengeUrl(origin: string, species: PetSpecies, challenge: Challenge): string {
  const url = new URL(buildShareUrl(origin, species))
  url.searchParams.set('utm_source', 'challenge')
  url.searchParams.set('challenge', `${challenge.seed}.${challenge.score}`)
  // After the #, so the pet's name is never sent to a server with the page request.
  url.hash = new URLSearchParams({ by: challenge.name }).toString()

  return url.toString()
}

// Anyone can edit a link, so impossible scores and odd names are dropped here.
export function readChallenge(search: string, name = ''): Challenge | null {
  const params = new URLSearchParams(search)
  if (params.get('ref') !== SHARE_REF) return null
  const match = /^(\d{1,6})\.(\d{1,5})$/.exec(params.get('challenge') ?? '')
  if (!match) return null
  const seed = Number(match[1])
  const score = Number(match[2])
  if (seed < 1 || score < 1 || score > perfectScore(seed)) return null
  return { seed, score, name: [...name.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, 12).join('') }
}

let challengerName = ''

// Lifts the friend's pet name out of the address bar. Runs before analytics and error
// reporting start, because pet names must never reach them.
export function takeChallengerName(): string {
  const { hash, pathname, search } = window.location
  if (hash.startsWith('#by=')) {
    challengerName = new URLSearchParams(hash.slice(1)).get('by') ?? ''
    window.history.replaceState(window.history.state, '', pathname + search)
  }

  return challengerName
}

// The address without the dare, so a reload does not start it again.
export function withoutChallenge(href: string): string {
  const url = new URL(href)
  url.searchParams.delete('challenge')

  return url.pathname + url.search + url.hash
}
