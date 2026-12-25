import type { PetState, PetWelcome } from '~/types/pet'
import { createPromise } from '~/utils/petPromise'

// The first minute with a new friend: pet it, care for it, open the housewarming gift.
// Only new friends carry it, and it is gone once the gift is opened.
export type WelcomeStep = 'pat' | 'care' | 'gift'

// Enough for one thing on the island.
export const WELCOME_COINS = 100

export function createWelcome(): PetWelcome {
  return { patted: false, cared: false }
}

// Caring first is fine too: nobody is held up at petting.
export function getWelcomeStep(welcome: PetWelcome | undefined): WelcomeStep | null {
  if (!welcome) return null
  if (welcome.cared) return 'gift'

  return welcome.patted ? 'care' : 'pat'
}

export function normalizeWelcome(value: unknown): Pick<PetState, 'welcome'> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const { patted, cared } = value as Record<string, unknown>

  return { welcome: { patted: patted === true, cared: cared === true } }
}

// Null when there is no gift waiting. Opening it promises another one for tomorrow.
export function openWelcomeGift(state: PetState, now = Date.now()): PetState | null {
  if (getWelcomeStep(state.welcome) !== 'gift') return null
  const { welcome: _opened, ...rest } = state

  return { ...rest, promise: createPromise(now), island: { ...state.island, coins: state.island.coins + WELCOME_COINS } }
}
