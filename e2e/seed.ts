import type { Page } from '@playwright/test'
import { getActiveSeason } from '../utils/petSeason'

type Seed = {
  hoursAway?: number
  careUsed?: number
  recharged?: boolean
  level?: number
  exp?: number
  coins?: number
  // Resting friends.
  friends?: { species: string, name: string }[]
  // Days in a row up to yesterday.
  streak?: number
  // Whichever season event is on has greeted already, unless a test says otherwise.
  seasonSeen?: string
  season?: { key: string, stamps: number, lastStampOn: string, outfits: string[] }
}

// Starts the page with a pet that already lives here.
export async function seedPet(page: Page, seed: Seed = {}): Promise<void> {
  await page.addInitScript((input) => {
    if (sessionStorage.getItem('e2e-seeded')) return
    sessionStorage.setItem('e2e-seeded', '1')
    const now = Date.now()
    const then = now - (input.hoursAway ?? 0) * 3_600_000
    const keyOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const dateKey = keyOf(new Date(now))

    localStorage.setItem('tab-pet:locale', 'ko')
    localStorage.setItem('tab-pet:pin-tip-dismissed', '1')
    if (input.seasonSeen) localStorage.setItem('tab-pet:season-seen', input.seasonSeen)
    localStorage.setItem('tab-pet:state', JSON.stringify({
      version: 4,
      species: 'hamster',
      name: '콩이',
      stats: { fullness: 40, energy: 70, cleanliness: 66 },
      growth: { level: input.level ?? 2, exp: input.exp ?? 30, affinityExp: 20 },
      settings: {
        titleMode: 'disguise',
        titleVisibility: 'inactive-only',
        disguiseTitleId: 'project-dashboard',
        customDisguiseTitle: '',
        titleAnimationEnabled: false,
        themeId: 'light',
      },
      actionLimit: { windowStartedAt: then, used: input.careUsed ?? 2, bonusUses: 0 },
      dailyGoal: { dateKey, goalId: 'recommended-care', progress: 0, completedAt: null, claimedAt: null },
      personality: { personality: null, earlyActionCounts: { feed: 1, play: 1, sleep: 0, wash: 0 }, assignedAt: null },
      streak: input.streak ? { current: input.streak, best: input.streak, lastCareDateKey: keyOf(new Date(now - 86_400_000)), gifted: 3 } : { current: 1, best: 5, lastCareDateKey: dateKey },
      season: input.season,
      friends: input.friends?.map((friend) => ({ ...friend, growth: { level: 3, exp: 0, affinityExp: 0 } })),
      island: input.coins === undefined ? undefined : { coins: input.coins, owned: [], placed: {} },
      lastUpdatedAt: then,
      lastPlayedAt: then,
    }))
  }, { seasonSeen: getActiveSeason()?.key, ...seed })
}
