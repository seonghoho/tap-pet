import { describe, expect, it } from 'vitest'
import { PET_STORAGE_VERSION } from '~/constants/pet'
import type { PetMemory, PetState } from '~/types/pet'
import { decodePetBackup, encodePetBackup } from '~/utils/petBackup'
import { createInitialPetState } from '~/utils/petFactory'
import { callFriend, inviteFriend } from '~/utils/petFriends'
import { countDaysTogether, normalizeMemories, rememberChanges } from '~/utils/petMemory'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'

const DAY = 86_400_000
const NOW = new Date(2026, 0, 10, 23, 30).getTime()
const kindsOf = (state: PetState) => (state.memories ?? []).map(({ kind, value, species }) => [species, kind, value].filter(Boolean).join(' '))
const first = () => rememberChanges(null, createInitialPetState('cat', NOW, { name: '몽이', settings: { outfit: 'ribbon' } }), NOW)
const change = (state: PetState, patch: Partial<PetState>, now = NOW) => rememberChanges(state, { ...state, ...patch }, now)

describe('memories', () => {
  it('keeps the day someone moved in, by the local date and with what was worn', () => {
    expect(first().memories).toEqual([{ kind: 'met', on: '2026-01-10', species: 'cat', outfit: 'ribbon' }])
    const state = first()
    const rich = { ...state, island: { ...state.island, coins: 9999 } }
    const two = rememberChanges(rich, inviteFriend(rich, 'dog', '보리', NOW)!, NOW)
    expect(kindsOf(two)).toEqual(['cat met', 'dog met'])
    // Calling someone back is an ordinary day, however well grown they are.
    const grown = { ...two, friends: two.friends!.map((friend) => ({ ...friend, growth: { ...friend.growth, level: 12 } })) }
    expect(rememberChanges(grown, callFriend(grown, 'cat', NOW)!, NOW).memories).toEqual(two.memories)
  })

  it('keeps every fifth level, even when it is jumped over', () => {
    const level = (state: PetState, to: number) => change(state, { growth: { ...state.growth, level: to } })
    const four = level(first(), 4)
    expect(kindsOf(four)).toEqual(['cat met'])
    expect(kindsOf(level(four, 6))).toEqual(['cat met', 'cat level 5'])
    expect(kindsOf(level(level(four, 6), 7))).toHaveLength(2)
  })

  it('keeps streaks and finished seasons once for the whole household', () => {
    const state = first()
    const streak = (from: PetState, current: number) => change(from, { streak: { ...from.streak, current } })
    const three = streak(streak(state, 2), 3)
    expect(kindsOf(three)).toEqual(['cat met', 'cat streak 3'])
    expect(kindsOf(streak(streak(three, 1), 3))).toHaveLength(2)
    const season = (from: PetState, stamps: number, key: string) => change(from, { season: { ...from.season, key, stamps } })
    const done = season(season(state, 4, 'christmas-2026'), 5, 'christmas-2026')
    expect(kindsOf(done)).toEqual(['cat met', 'cat season christmas-2026'])
    expect(kindsOf(season(done, 5, 'christmas-2027'))).toHaveLength(3)
  })

  it('counts the days together from the first of them', () => {
    expect(countDaysTogether(first().memories!, NOW)).toBe(1)
    expect(countDaysTogether(first().memories!, NOW + 9 * DAY)).toBe(10)
    expect(countDaysTogether([], NOW)).toBeNull()
  })

  it('survives saving and moving, and drops what it cannot read', () => {
    const state = first()
    expect(parseStoredPetState(toStoredPetState(state, PET_STORAGE_VERSION), NOW)?.memories).toEqual(state.memories)
    expect(decodePetBackup(encodePetBackup(state), NOW)?.memories).toEqual(state.memories)
    expect(normalizeMemories([null, { kind: 'met', on: 'soon', species: 'cat' }, { kind: 'level', on: '2026-01-10', species: 'cat', value: 'x' }, { kind: 'season', on: '2026-01-10', species: 'cat', value: 'moon-2026' }])).toEqual({})
    expect(normalizeMemories(undefined)).toEqual({})
  })

  it('lets the oldest go in the end, but never a first day', () => {
    const many: PetMemory[] = [{ kind: 'met', on: '2026-01-01', species: 'cat' }, ...Array.from({ length: 200 }, (_, i): PetMemory => ({ kind: 'level', on: '2026-01-02', species: 'cat', value: (i + 1) * 5 }))]
    const { memories } = normalizeMemories(many)
    expect(memories).toHaveLength(150)
    expect(memories![0]!.kind).toBe('met')
    expect(memories!.at(-1)!.value).toBe(1000)
  })
})
