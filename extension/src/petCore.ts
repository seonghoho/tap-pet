// The extension's pet model: the same rules as the website, minus the page-only parts
// (reaction hold, cooldown timers, reward feedback). Pure functions, easy to test.
import { PET_STORAGE_VERSION } from '~/constants/pet'
import type { PetAction, PetOutfitId, PetSpecies, PetState, PetStatus } from '~/types/pet'
import { type Entitlement, ownsProduct } from '~/utils/entitlements'
import { consumeActionLimitUse, getActionLimitInfo } from '~/utils/petActionLimit'
import { applyCareAction } from '~/utils/petCare'
import { applyOfflineDecay } from '~/utils/petDecay'
import { createInitialPetState } from '~/utils/petFactory'
import { recordPersonalityCareAction } from '~/utils/petPersonality'
import { addCoins, getLevelUpCoins } from '~/utils/petIsland'
import { getPetStatus } from '~/utils/petStatus'
import { canWear, stampSeason } from '~/utils/petSeason'
import { recordStreakCare } from '~/utils/petStreak'
import { rememberChanges } from '~/utils/petMemory'
import { parseStoredPetState, toStoredPetState } from '~/utils/petValidation'

export type CareOutcome =
  | { ok: true, state: PetState, gainedExp: number }
  | { ok: false, reason: 'limit' }

export function loadPet(raw: unknown, now: number): PetState | null {
  const parsed = parseStoredPetState(raw, now)
  if (!parsed) return null

  return {
    ...parsed,
    stats: applyOfflineDecay(parsed.stats, parsed.lastUpdatedAt, now),
    lastUpdatedAt: now,
  }
}

export function serializePet(state: PetState): unknown {
  return toStoredPetState(state, PET_STORAGE_VERSION)
}

export function adoptPet(species: PetSpecies, name: string, now: number): PetState {
  return rememberChanges(null, createInitialPetState(species, now, {
    name,
    settings: { titleMode: 'disguise' },
  }), now)
}

export function careFor(state: PetState, action: PetAction, now: number): CareOutcome {
  const actionLimit = consumeActionLimitUse(state.actionLimit, now)
  if (!actionLimit) return { ok: false, reason: 'limit' }

  const result = applyCareAction({ stats: state.stats, growth: state.growth, action })

  const cared: PetState = {
    ...state,
    stats: result.stats,
    growth: result.growth,
    actionLimit,
    personality: recordPersonalityCareAction(state.personality, action, now),
    streak: recordStreakCare(state.streak, now),
    island: addCoins(state.island, getLevelUpCoins(state.growth.level, result.growth.level)),
    lastPlayedAt: action === 'play' ? now : state.lastPlayedAt,
    lastUpdatedAt: now,
  }

  return { ok: true, gainedExp: result.gainedExp, state: rememberChanges(state, stampSeason(cared, now)?.state ?? cared, now) }
}

export function statusOf(state: PetState, now: number): PetStatus {
  return getPetStatus(state.stats, state.lastPlayedAt, now)
}

export function remainingCare(state: PetState, now: number): number {
  return getActionLimitInfo(state.actionLimit, now).remaining
}

// Same rule as the website: an outfit shows only while its pack is owned or once it is earned.
export function visibleOutfit(state: PetState, entitlements: readonly Entitlement[]): PetOutfitId | null {
  const { outfit } = state.settings

  return outfit && canWear(outfit, state.season.outfits, ownsProduct(entitlements, 'outfit-pack')) ? outfit : null
}

export function wearOutfit(state: PetState, outfit: PetOutfitId | null, now: number): PetState {
  return { ...state, settings: { ...state.settings, outfit }, lastUpdatedAt: now }
}
