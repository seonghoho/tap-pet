import { describe, expect, it } from 'vitest'
import { FRIEND_PRICES } from '~/constants/island'
import { PET_STORAGE_VERSION } from '~/constants/pet'
import type { PetSpecies, PetState } from '~/types/pet'
import { decodePetBackup, encodePetBackup } from '~/utils/petBackup'
import { createInitialPetState } from '~/utils/petFactory'
import { callFriend, countFriends, getFriendPrice, getIslandLevel, inviteFriend } from '~/utils/petFriends'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'

const NOW = new Date(2026, 0, 10, 12).getTime()
const HOUR = 3_600_000

function household(coins = 10_000): PetState {
  const first = createInitialPetState('cat', NOW, { name: '몽이', settings: { outfit: 'ribbon' } })

  return { ...first, stats: { fullness: 33, energy: 44, cleanliness: 55 }, growth: { level: 7, exp: 5, affinityExp: 90 }, island: { ...first.island, coins }, streak: { ...first.streak, current: 4 } }
}

describe('friends', () => {
  it('brings a new friend out for coins, and everything shared stays', () => {
    const state = household()
    const two = inviteFriend(state, 'dog', '보리', NOW)!

    expect(two).toMatchObject({ species: 'dog', name: '보리', growth: { level: 1 }, streak: { current: 4 } })
    expect(two.settings.outfit).toBeNull()
    expect(two.island.coins).toBe(10_000 - FRIEND_PRICES[0]!)
    expect(two.friends).toHaveLength(1)
    expect(getIslandLevel(two)).toBe(7)
    expect(getFriendPrice(two)).toBe(FRIEND_PRICES[1])
  })

  it('needs enough coins, and one of each kind is enough', () => {
    expect(inviteFriend(household(FRIEND_PRICES[0]! - 1), 'dog', 'x', NOW)).toBeNull()
    expect(inviteFriend(household(), 'cat', 'x', NOW)).toBeNull()
    expect(inviteFriend(inviteFriend(household(), 'dog', 'x', NOW)!, 'cat', 'x', NOW)).toBeNull()
  })

  it('lets friends rest without getting hungry, bored or undressed', () => {
    const two = inviteFriend({ ...household(), lastPlayedAt: NOW - HOUR }, 'dog', '보리', NOW)!
    const back = callFriend(two, 'cat', NOW + 100 * HOUR)!

    expect(back).toMatchObject({ species: 'cat', name: '몽이', stats: { fullness: 33, energy: 44, cleanliness: 55 }, growth: { level: 7, exp: 5 } })
    expect(back.settings.outfit).toBe('ribbon')
    expect(back.lastPlayedAt).toBe(NOW + 99 * HOUR)
    expect(back.friends!.map((friend) => friend.species)).toEqual(['dog'])
    expect(callFriend(back, 'rabbit', NOW)).toBeNull()
  })

  it('has room for all six', () => {
    let state = household()
    for (const species of ['dog', 'hedgehog', 'rabbit', 'penguin', 'hamster'] as PetSpecies[]) state = inviteFriend(state, species, species, NOW)!

    expect(countFriends(state)).toBe(6)
    expect(getFriendPrice(state)).toBeNull()
    expect(state.island.coins).toBe(10_000 - FRIEND_PRICES.reduce((sum, price) => sum + price, 0))
  })

  it('keeps everyone when saved and when moved with a backup code', () => {
    const two = inviteFriend(household(), 'dog', '보리', NOW)!

    expect(parseStoredPetState(JSON.parse(JSON.stringify(toStoredPetState(two, PET_STORAGE_VERSION))), NOW)!.friends).toEqual(two.friends)
    expect(decodePetBackup(encodePetBackup(two), NOW)!.friends).toEqual(two.friends)
  })

  it('reads saves from before friends, and cleans up damaged ones', () => {
    const stored = toStoredPetState(household(), PET_STORAGE_VERSION)
    expect(parseStoredPetState(stored, NOW)).not.toHaveProperty('friends')
    const friends = [null, { species: 'cat' }, { species: 'dragon' }, { species: 'dog', name: ' ', outfit: 'cape', growth: null }, { species: 'dog', name: 'twice' }]
    const parsed = parseStoredPetState({ ...stored, friends }, NOW)!

    expect(parsed.friends).toHaveLength(1)
    expect(parsed.friends![0]).toMatchObject({ species: 'dog', name: '초코', outfit: null, growth: { level: 1 }, sincePlay: 0 })
  })
})
