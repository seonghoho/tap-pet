import { bestPossible } from '~/game/games'
import { GAME_IDS, type GameId } from '~/game/round'
import { DECOR_SLOTS } from '~/constants/island'
import type { PetIsland, PetOutfitId, PetSpecies } from '~/types/pet'
import { getDecor } from '~/utils/petIsland'
import { isPetOutfitId, isPetSpecies } from '~/utils/petValidation'

// Every shared friend card carries a link back here, so whoever sees the card can
// adopt the same kind of friend. The UTM tags let PostHog pageviews attribute visits.
export const SHARE_REF = 'share'

// Chat apps show a picture for an address without opening the game, so each kind of link
// has an address of its own per friend: /island/rabbit. These pages are the same game with
// their own preview (see nuxt.config.ts and tools/render-sprites.mjs).
export const LINK_KINDS = ['invite', 'dare', 'island'] as const
export type LinkKind = (typeof LINK_KINDS)[number]

export function readLinkPath(pathname: string): { kind: LinkKind, species: PetSpecies } | null {
  const [, kind, species, ...rest] = pathname.replace(/\/$/, '').split('/')
  const known = LINK_KINDS.find((item) => item === kind)

  return known && isPetSpecies(species) && rest.length === 0 ? { kind: known, species } : null
}

export function buildShareUrl(origin: string, species: PetSpecies, kind: LinkKind = 'invite'): string {
  const url = new URL(`/${kind}/${species}`, origin)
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

// In front of the seed. None is snack catching, from when that was the only game.
const GAME_LETTERS: Record<GameId, string> = { snack: '', rope: 'r', song: 's' }

export type Challenge = { game: GameId, seed: number, score: number, name: string }

// A dare: the link carries the round's seed, so the friend plays the very same one.
// Links without a letter are from when snack catching was the only game.
export function buildChallengeUrl(origin: string, species: PetSpecies, challenge: Challenge): string {
  const url = new URL(buildShareUrl(origin, species, 'dare'))
  url.searchParams.set('utm_source', 'challenge')
  url.searchParams.set('challenge', `${GAME_LETTERS[challenge.game]}${challenge.seed}.${challenge.score}`)
  // After the #, so the pet's name is never sent to a server with the page request.
  url.hash = new URLSearchParams({ by: challenge.name }).toString()

  return url.toString()
}

// Anyone can edit a link, so impossible scores and odd names are dropped here.
export function readChallenge(search: string, name = ''): Challenge | null {
  const params = new URLSearchParams(search)
  if (params.get('ref') !== SHARE_REF) return null
  const match = /^([rs]?)(\d{1,6})\.(\d{1,5})$/.exec(params.get('challenge') ?? '')
  if (!match) return null
  const game = GAME_IDS.find((id) => GAME_LETTERS[id] === match[1])!
  const seed = Number(match[2])
  const score = Number(match[3])
  if (seed < 1 || score < 1 || score > bestPossible(game, seed)) return null
  
  return { game, seed, score, name: cleanName(name) }
}

function cleanName(name: string): string {
  return [...name.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, 12).join('')
}

// All a visitor sees of an island. It travels in the link itself: nothing is stored anywhere,
// so the visitor sees the island as it was when the link was made.
export type IslandView = {
  species: PetSpecies
  name: string
  level: number
  outfit: PetOutfitId | null
  placed: PetIsland['placed']
  // The friends resting there, and what the best grown one of the house has earned.
  mates: readonly { species: PetSpecies, outfit: PetOutfitId | null }[]
  topLevel: number
}

// Everyone who lives together, for a card of them all.
export type Household = { island: IslandView, names: readonly string[], isComplete: boolean }

export function buildIslandUrl(origin: string, island: IslandView): string {
  const url = new URL(buildShareUrl(origin, island.species, 'island'))
  url.searchParams.set('utm_source', 'island')
  url.searchParams.set('island', [island.level, island.outfit ?? '', ...DECOR_SLOTS.flatMap((slot) => island.placed[slot] ?? [])].join('.'))
  if (island.mates.length) {
    // 14.dog-santa-hat.cat: a part of its own, which older versions of the game skip.
    url.searchParams.set('with', [island.topLevel, ...island.mates.map(({ species, outfit }) => (outfit ? `${species}-${outfit}` : species))].join('.'))
  }
  url.hash = new URLSearchParams({ by: island.name }).toString()

  return url.toString()
}

// Unknown items are left out rather than refused, so links outlive changes to the shop.
export function readIsland(search: string, name = ''): IslandView | null {
  const species = readInviteSpecies(search)
  const text = new URLSearchParams(search).get('island')
  if (!species || !text) return null
  const [level = '', outfit, ...items] = text.split('.')
  if (!/^\d{1,3}$/.test(level) || Number(level) < 1) return null
  const placed: PetIsland['placed'] = {}
  for (const item of items.slice(0, DECOR_SLOTS.length)) {
    const decor = getDecor(item)
    if (decor) placed[decor.slot] = decor.id
  }

  return { species, name: cleanName(name), level: Number(level), outfit: isPetOutfitId(outfit) ? outfit : null, placed, ...readHousehold(search, species, Number(level)) }
}

// One of each kind at most, and never a second one of the friend who is out.
function readHousehold(search: string, host: PetSpecies, level: number): Pick<IslandView, 'mates' | 'topLevel'> {
  const [top = '', ...items] = (new URLSearchParams(search).get('with') ?? '').split('.')
  const met = new Set<PetSpecies>([host])
  const mates: { species: PetSpecies, outfit: PetOutfitId | null }[] = []
  for (const item of items) {
    const [species, ...rest] = item.split('-')
    const outfit = rest.join('-')
    if (!isPetSpecies(species) || met.has(species)) continue
    met.add(species)
    mates.push({ species, outfit: isPetOutfitId(outfit) ? outfit : null })
  }

  return { mates, topLevel: mates.length && /^\d{1,3}$/.test(top) ? Math.max(level, Number(top)) : level }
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

// The address without the dare or the visit, so a reload does not start it again.
export function withoutChallenge(href: string): string {
  const url = new URL(href)
  url.searchParams.delete('challenge')
  url.searchParams.delete('island')
  url.searchParams.delete('with')

  return url.pathname + url.search + url.hash
}
