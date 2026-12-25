import type { PetMemory, PetPersonality, PetState } from '~/types/pet'
import { SEASON_EVENTS, SEASON_STAMPS } from '~/constants/seasons'
import { getLocalDateKey } from '~/utils/petDailyGoal'
import { isPetOutfitId, isPetSpecies } from '~/utils/petValidation'

// The days worth looking back on. They are found by comparing the state before and after a
// change, so nothing that gives a level or a gift has to know about the album.

// Streak days worth a celebration card and a place in the album.
export const STREAK_MILESTONES: readonly number[] = [3, 7, 14, 30, 50, 100]
const MEMORY_LEVELS = 5
// Room for years of them, and still a backup code that can be pasted.
const MOST_MEMORIES = 150
const NATURES: readonly PetPersonality[] = ['calm', 'hungry', 'playful', 'sleepy', 'neat']

export const getNextMemoryLevel = (level: number) => (Math.floor(level / MEMORY_LEVELS) + 1) * MEMORY_LEVELS

type NewMemory = Pick<PetMemory, 'kind' | 'value'>

// `before` is null when the very first friend moves in.
export function rememberChanges(before: PetState | null, after: PetState, now: number): PetState {
  const isKnown = (memory: NewMemory) => after.memories?.some((old) => old.kind === memory.kind && old.value === memory.value && (isShared(old) || old.species === after.species))
  const found = findMemories(before, after).filter((memory) => !isKnown(memory))
  if (!found.length) return after
  const on = getLocalDateKey(now)
  const { species, settings: { outfit } } = after

  return { ...after, memories: trim([...(after.memories ?? []), ...found.map((memory) => ({ ...memory, on, species, ...(outfit ? { outfit } : {}) }))]) }
}

function findMemories(before: PetState | null, after: PetState): NewMemory[] {
  const isNew = !before || (before.species !== after.species && !before.friends?.some(({ species }) => species === after.species))
  if (isNew) return [{ kind: 'met' }]
  const found: NewMemory[] = []
  const { current } = after.streak
  if (current > before.streak.current && STREAK_MILESTONES.includes(current)) found.push({ kind: 'streak', value: current })
  if (after.season.key && after.season.stamps >= SEASON_STAMPS && (before.season.key !== after.season.key || before.season.stamps < SEASON_STAMPS)) {
    found.push({ kind: 'season', value: after.season.key })
  }
  // Changing places with a resting friend is not growing up.
  if (before.species !== after.species) return found
  const nature = after.personality.personality
  if (nature && !before.personality.personality) found.push({ kind: 'nature', value: nature })
  const level = getNextMemoryLevel(after.growth.level) - MEMORY_LEVELS
  if (level > 0 && before.growth.level < level) found.push({ kind: 'level', value: level })

  return found
}

// Days in a row and seasons belong to the whole household, the rest to one friend.
function isShared({ kind }: PetMemory): boolean {
  return kind === 'streak' || kind === 'season'
}

// The day someone moved in is never let go.
function trim(memories: PetMemory[]): PetMemory[] {
  let extra = memories.length - MOST_MEMORIES

  return extra <= 0 ? memories : memories.filter(({ kind }) => kind === 'met' || extra-- <= 0)
}

// Counting the first day as day one. Null while no first day is known.
export function countDaysTogether(memories: readonly PetMemory[], now: number): number | null {
  const first = memories.filter(({ kind }) => kind === 'met').map(({ on }) => on).sort()[0]
  if (!first) return null

  return Math.max(1, Math.round((Date.parse(getLocalDateKey(now)) - Date.parse(first)) / 86_400_000) + 1)
}

export function normalizeMemories(value: unknown): { memories?: PetMemory[] } {
  if (!Array.isArray(value)) return {}
  const memories = (value as unknown[]).flatMap((raw): PetMemory[] => {
    if (typeof raw !== 'object' || raw === null) return []
    const { kind, on, species, outfit, value: detail } = raw as Record<string, unknown>
    if (!isPetSpecies(species) || typeof on !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on))) return []
    const base = { on, species, ...(isPetOutfitId(outfit) ? { outfit } : {}) }
    if (kind === 'met') return [{ kind, ...base }]
    if ((kind === 'level' || kind === 'streak') && Number.isInteger(detail) && Number(detail) > 0) return [{ kind, value: Number(detail), ...base }]
    if (kind === 'nature' && NATURES.includes(detail as PetPersonality)) return [{ kind, value: detail as PetPersonality, ...base }]
    if (kind === 'season' && typeof detail === 'string' && SEASON_EVENTS.some(({ id }) => detail.startsWith(`${id}-`))) return [{ kind, value: detail, ...base }]

    return []
  })

  return memories.length ? { memories: trim(memories) } : {}
}
