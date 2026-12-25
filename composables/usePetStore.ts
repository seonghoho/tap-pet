import { computed, getCurrentInstance, onBeforeUnmount, onMounted, readonly } from 'vue'
import type { Ref } from 'vue'
import { useState } from '#app'
import {
  ACTION_COOLDOWN_MS,
  ACTION_LIMIT_AD_REWARD_USES,
  ACTION_LIMIT_REWARD_FEEDBACK_TTL_MS,
  ACTION_REACTION_HOLD_MS,
  DEFAULT_SETTINGS, PET_STORAGE_KEY } from '~/constants/pet'
import type {
  DecorId,
  DisguiseTitleId,
  PetAction,
  PetActionLimitRewardFeedback,
  PetCareFeedback,
  PetDailyGoalId,
  PetDailyGoalReward,
  PetDailyGoalRewardFeedback,
  PetReturnReport,
  PetSettings,
  PetSpecies,
  PetStats,
  PetState,
  PetStatus,
  ThemeId,
} from '~/types/pet'
import {
  applyCareAction,
  getCareActionRewardPreview,
  getRecommendedCareAction,
  isPetRestingFromCare,
} from '~/utils/petCare'
import {
  consumeActionLimitUse,
  getActionLimitInfo,
  grantRewardedActionUses,
} from '~/utils/petActionLimit'
import { decodePetBackupWithPurchases, encodePetBackup } from '~/utils/petBackup'
import type { Entitlement } from '~/utils/entitlements'
import { accumulateLiveDecay, applyOfflineDecay } from '~/utils/petDecay'
import { createInitialPetState } from '~/utils/petFactory'
import {
  claimDailyGoalReward as claimGoal,
  getUnclaimedReward,
  progressDailyGoal,
  replaceGameGoal,
  resolveDailyGoalForToday,
  getLocalDateKey,
} from '~/utils/petDailyGoal'
import { callFriend, getIslandLevel, inviteFriend } from '~/utils/petFriends'
import { addAffinityExp, addLevelExp, getAffinityLevel, getAffinityProgress, getLevelProgress } from '~/utils/petGrowth'
import { getActiveSeason, stampSeason } from '~/utils/petSeason'
import { addCoins, buyDecor, getLevelUpCoins, takeVisitGift, toggleDecor } from '~/utils/petIsland'
import { rememberChanges } from '~/utils/petMemory'
import { type PetLevelUnlock, getLevelUnlocksForTransition } from '~/utils/petLevelUnlocks'
import {
  getPetPersonalityBonus,
  recordPersonalityCareAction,
} from '~/utils/petPersonality'
import { createPetReturnReport } from '~/utils/petReturnReport'
import { getActiveStreak, hasCaredToday, recordStreakCare } from '~/utils/petStreak'
import { describeStreakGift, getDaysToGift, getNextStreakGift, giveStreakGift } from '~/utils/petStreakGift'
import { getPetStatus } from '~/utils/petStatus'
import { getPromisedGift, isPromiseReady, openPromisedGift } from '~/utils/petPromise'
import { getWelcomeStep, openWelcomeGift } from '~/utils/petWelcome'
import { clampStat, isDisguiseTitleId, isPetOutfitId, isPetSpecies, isThemeId } from '~/utils/petValidation'

type SidePanelMode = 'status' | 'settings'
type ActionScheduler = (callback: () => void) => void
type PetStoreOptions = {
  scheduleAction?: ActionScheduler
}
type PersonalityRevealFeedback = NonNullable<PetCareFeedback['personalityReveal']>

const CLOCK_UPDATE_INTERVAL_MS = 1000 * 60

const EMPTY_DECAY_CARRY: PetStats = { fullness: 0, energy: 0, cleanliness: 0 }

let clockIntervalId: number | null = null
let clockSubscriberCount = 0
let clockTickHandler: (() => void) | null = null

export function usePetStore(options: PetStoreOptions = {}) {
  const storage = useLocalPetStorage()
  const petState = useState<PetState | null>('tab-pet:pet-state', () => null)
  const isReady = useState<boolean>('tab-pet:is-ready', () => false)
  const hasRestored = useState<boolean>('tab-pet:has-restored', () => false)
  const now = useState<number>('tab-pet:now', () => Date.now())
  const draftSettings = useState<PetSettings>('tab-pet:draft-settings', () => ({
    ...DEFAULT_SETTINGS,
  }))
  const actionCooldowns = useState<Record<PetAction, number>>('tab-pet:action-cooldowns', () => ({
    feed: 0,
    play: 0,
    sleep: 0,
    wash: 0,
  }))
  const activeReaction = useState<PetAction | null>('tab-pet:active-reaction', () => null)
  const sidePanelMode = useState<SidePanelMode>('tab-pet:side-panel-mode', () => 'status')
  const actionGeneration = useState<number>('tab-pet:action-generation', () => 0)
  const latestActionRunId = useState<number>('tab-pet:latest-action-run-id', () => 0)
  const lastCareFeedback = useState<PetCareFeedback | null>('tab-pet:last-care-feedback', () => null)
  const pendingPersonalityReveal = useState<PersonalityRevealFeedback | null>(
    'tab-pet:pending-personality-reveal',
    () => null,
  )
  const returnReport = useState<PetReturnReport | null>('tab-pet:return-report', () => null)
  const dailyGoalRewardFeedbackState = useState<PetDailyGoalRewardFeedback | null>(
    'tab-pet:daily-goal-reward-feedback',
    () => null,
  )
  // Levels gained outside of care (goals, mini game); care reports its own.
  const lastLevelUp = useState<{ from: number, level: number, unlocks: PetLevelUnlock[] } | null>('tab-pet:last-level-up', () => null)
  const actionLimitRewardFeedbackState = useState<PetActionLimitRewardFeedback | null>(
    'tab-pet:action-limit-reward-feedback',
    () => null,
  )

  // Runtime-only: the fractional decay not yet applied, and when we last measured it.
  const decayCarry = useState<PetStats>('tab-pet:decay-carry', () => ({ ...EMPTY_DECAY_CARRY }))
  // A save existed but couldn't be read; it was set aside under its own key.
  const unreadableSave = useState<boolean>('tab-pet:unreadable-save', () => false)
  const lastDecayAt = useState<number | null>('tab-pet:last-decay-at', () => null)

  usePetClock(now, () => {
    settleGoalDay()
    applyLiveDecay()
  })

  const activeSettings = computed(() => petState.value?.settings ?? draftSettings.value)
  const draftDisguiseTitleId = computed(() => activeSettings.value.disguiseTitleId)
  const draftThemeId = computed(() => activeSettings.value.themeId)

  const petStatus = computed(() => {
    if (!petState.value) return null

    return getPetStatus(petState.value.stats, petState.value.lastPlayedAt, now.value)
  })
  const activeSeason = computed(() => getActiveSeason(now.value))
  const dailyGoal = computed(() => {
    if (!petState.value) return null

    return resolveDailyGoalForToday(petState.value.dailyGoal, now.value)
  })
  const recommendedCareAction = computed(() => {
    if (!petState.value || !petStatus.value) return null

    const recommendation = getRecommendedCareAction({
      stats: petState.value.stats,
      status: petStatus.value,
    })

    return isPetRestingFromCare(recommendation, petState.value.stats) ? null : recommendation
  })
  const recommendedCareRewardPreview = computed(() => {
    const recommendation = recommendedCareAction.value
    if (!petState.value || !recommendation) return null

    return getCareActionRewardPreview({
      stats: petState.value.stats,
      growth: petState.value.growth,
      action: recommendation.action,
    })
  })
  const promisedGift = computed(() => {
    const state = petState.value

    return state?.promise ? { gift: getPromisedGift(state), isReady: isPromiseReady(state.promise, now.value), told: state.promise.told } : null
  })
  const welcomeStep = computed(() => getWelcomeStep(petState.value?.welcome))
  const streakInfo = computed(() => {
    if (!petState.value) return null

    const streak = petState.value.streak

    const next = getNextStreakGift(streak)
    const current = getActiveStreak(streak, now.value)

    return {
      current,
      best: streak.best,
      caredToday: hasCaredToday(streak, now.value),
      next: next && { gift: describeStreakGift(next, petState.value.island.owned), daysLeft: getDaysToGift(next, current) },
    }
  })
  const levelProgress = computed(() =>
    petState.value ? getLevelProgress(petState.value.growth) : null,
  )
  const affinityProgress = computed(() =>
    petState.value ? getAffinityProgress(petState.value.growth.affinityExp) : null,
  )
  const actionLimitInfo = computed(() => {
    if (petState.value) return getActionLimitInfo(petState.value.actionLimit, now.value)

    return getActionLimitInfo(
      {
        windowStartedAt: now.value,
        used: 0,
        bonusUses: 0,
      },
      now.value,
    )
  })
  const actionLimitRewardFeedback = computed(() => {
    const feedback = actionLimitRewardFeedbackState.value
    if (!feedback) return null

    if (now.value - feedback.createdAt > ACTION_LIMIT_REWARD_FEEDBACK_TTL_MS) return null

    return feedback
  })

  function restorePet(): void {
    if (!import.meta.client || hasRestored.value) return

    const restoredAt = Date.now()
    now.value = restoredAt
    const restored = storage.loadPetStateWithMeta(restoredAt)
    petState.value = restored.state
    if (restored.state && restored.previousLastUpdatedAt !== null) {
      const restoredStatus = getPetStatus(
        restored.state.stats,
        restored.state.lastPlayedAt,
        restoredAt,
      )
      returnReport.value = createPetReturnReport({
        state: restored.state,
        previousLastUpdatedAt: restored.previousLastUpdatedAt,
        now: restoredAt,
        recommendedCareAction: getRestAwareRecommendation(restored.state.stats, restoredStatus),
      })
    } else {
      returnReport.value = null
    }
    startLiveDecay(restoredAt, restored.decayCarry)
    settleGoalDay()
    unreadableSave.value = restored.unreadable
    hasRestored.value = true
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('storage', handleStorageFromOtherTab)
    }
    isReady.value = true
  }

  function initializePet(species: PetSpecies): void {
    if (!isPetSpecies(species)) return

    actionGeneration.value += 1
    latestActionRunId.value += 1
    activeReaction.value = null
    lastCareFeedback.value = null
    pendingPersonalityReveal.value = null
    returnReport.value = null
    dailyGoalRewardFeedbackState.value = null
    actionLimitRewardFeedbackState.value = null
    const createdAt = Date.now()
    startLiveDecay(createdAt)
    commitState(
      createInitialPetState(species, createdAt, {
        settings: {
          ...draftSettings.value,
        },
      }),
      null,
    )
  }

  function performAction(action: PetAction): void {
    if (!petState.value || isActionCoolingDown(action)) return

    settleGoalDay()
    const startedAt = Date.now()
    const consumedLimit = consumeActionLimitUse(petState.value.actionLimit, startedAt)
    if (!consumedLimit) return

    lastCareFeedback.value = null
    returnReport.value = null
    actionLimitRewardFeedbackState.value = null
    dailyGoalRewardFeedbackState.value = null
    const wasRecommendedCareAction = recommendedCareAction.value?.action === action
    // With every stat comfortable there is no recommendation; any care then counts,
    // so an attentive player can still finish today's goal.
    const countsForDailyGoal = recommendedCareAction.value ? wasRecommendedCareAction : true
    actionCooldowns.value = {
      ...actionCooldowns.value,
      [action]: startedAt + ACTION_COOLDOWN_MS[action],
    }
    commitState({
      ...petState.value,
      actionLimit: consumedLimit,
    })
    activeReaction.value = action
    const pendingGeneration = actionGeneration.value
    const actionRunId = latestActionRunId.value + 1
    latestActionRunId.value = actionRunId

    const resolveAction = () => {
      if (!petState.value || actionGeneration.value !== pendingGeneration) return

      const previousState = petState.value
      const previousAffinityLevel = getAffinityLevel(previousState.growth.affinityExp)
      const resolvedAt = Date.now()
      const eligibleReward = getCareActionRewardPreview({
        stats: previousState.stats,
        growth: previousState.growth,
        action,
      })
      const nextPersonality = recordPersonalityCareAction(
        previousState.personality,
        action,
        resolvedAt,
      )
      const personalityBonus = getPetPersonalityBonus({
        personality: nextPersonality.personality,
        action,
        gainedExp: eligibleReward.gainedExp,
        gainedAffinityExp: eligibleReward.gainedAffinityExp,
      })
      const personalityReveal =
        !previousState.personality.personality && nextPersonality.personality
          ? {
              personality: nextPersonality.personality,
              reasonActionCounts: nextPersonality.earlyActionCounts,
            }
          : undefined
      const result = applyCareAction({
        stats: previousState.stats,
        growth: previousState.growth,
        action,
        rewardBonus: personalityBonus,
      })
      const nextAffinityLevel = getAffinityLevel(result.growth.affinityExp)
      const resolvedDailyGoal = progressDailyGoal(
        previousState.dailyGoal,
        { type: 'care', action, recommended: countsForDailyGoal },
        resolvedAt,
      )

      const caredState: PetState = {
        ...previousState,
        stats: result.stats,
        growth: result.growth,
        dailyGoal: resolvedDailyGoal,
        personality: nextPersonality,
        streak: recordStreakCare(previousState.streak, resolvedAt),
        island: addCoins(previousState.island, getLevelUpCoins(previousState.growth.level, result.growth.level)),
        lastPlayedAt: action === 'play' ? resolvedAt : previousState.lastPlayedAt,
        ...(previousState.welcome ? { welcome: { ...previousState.welcome, cared: true } } : {}),
      }
      const isNewDay = caredState.streak.lastCareDateKey !== previousState.streak.lastCareDateKey
      const gifted = isNewDay ? giveStreakGift(caredState) : null
      const stamped = stampSeason(gifted?.state ?? caredState, resolvedAt)
      commitState(stamped?.state ?? gifted?.state ?? caredState)
      if (latestActionRunId.value === actionRunId) {
        const revealFeedback = personalityReveal ?? pendingPersonalityReveal.value ?? undefined
        lastCareFeedback.value = {
          action,
          statChanges: getStatChanges(previousState.stats, result.stats),
          gainedExp: result.gainedExp,
          gainedAffinityExp: result.gainedAffinityExp,
          didLevelUp: result.growth.level > previousState.growth.level,
          didAffinityLevelUp: nextAffinityLevel > previousAffinityLevel,
          wasReduced: result.wasReduced,
          createdAt: resolvedAt,
          levelUnlocks: getNewUnlocks(previousState, result.growth.level),
          personalityReveal: revealFeedback,
          personalityBonus: personalityBonus ?? undefined,
          streakGift: gifted?.gift,
          season: stamped ? { stamps: stamped.stamps, gift: stamped.gift } : undefined,
        }
        pendingPersonalityReveal.value = null
      } else if (personalityReveal) {
        mergePersonalityRevealFeedback(personalityReveal)
      }
      if (latestActionRunId.value === actionRunId && activeReaction.value === action) {
        activeReaction.value = null
      }
    }

    scheduleCareAction(resolveAction)
  }

  function updatePetName(name: string): void {
    const trimmedName = name.trim()
    if (!trimmedName || !petState.value) return

    commitState({
      ...petState.value,
      name: trimmedName,
    })
  }

  function updatePetSettings(settings: Partial<PetSettings>): void {
    const nextSettings = getValidSettingsPatch(settings)
    if (Object.keys(nextSettings).length === 0) return

    if (!petState.value) {
      draftSettings.value = {
        ...draftSettings.value,
        ...nextSettings,
      }
      return
    }

    commitState({
      ...petState.value,
      settings: {
        ...petState.value.settings,
        ...nextSettings,
      },
    })
  }

  function setSidePanelMode(mode: SidePanelMode): void {
    if (!isSidePanelMode(mode)) return

    sidePanelMode.value = mode
  }

  function isActionCoolingDown(action: PetAction): boolean {
    return Date.now() < actionCooldowns.value[action]
  }

  function setDisguiseTitle(disguiseTitleId: DisguiseTitleId): void {
    updatePetSettings({ disguiseTitleId })
  }

  function setTheme(themeId: ThemeId): void {
    updatePetSettings({ themeId })
  }

  // No rewarded-ad SDK yet: this is a free once-a-day recharge. When an SDK is added,
  // call this only from its "reward granted" callback.
  function grantRewardedAdActions(): void {
    if (!petState.value) return

    const grantedAt = Date.now()
    const recharged = grantRewardedActionUses(petState.value.actionLimit, grantedAt)
    if (!recharged) return

    commitState({
      ...petState.value,
      actionLimit: recharged,
    })
    actionLimitRewardFeedbackState.value = {
      addedUses: ACTION_LIMIT_AD_REWARD_USES,
      createdAt: grantedAt,
    }
  }

  // Collects one finished goal; the last one of the day also pays the all-done bonus.
  function claimDailyGoalReward(id: PetDailyGoalId): void {
    settleGoalDay()
    if (!petState.value) return

    const claimed = claimGoal(petState.value.dailyGoal, id)
    if (!claimed) return

    commitState(applyReward({ ...petState.value, dailyGoal: claimed.state }, claimed.reward))
    dailyGoalRewardFeedbackState.value = {
      ...claimed.reward,
      kind: claimed.isAllClear ? 'all' : 'goal',
      createdAt: Date.now(),
    }
  }

  // A new day deals new goals. Rewards left uncollected yesterday are paid out, not lost.
  function settleGoalDay(): void {
    if (!petState.value) return

    const at = Date.now()
    const dailyGoal = resolveDailyGoalForToday(petState.value.dailyGoal, at)
    if (dailyGoal === petState.value.dailyGoal) return

    const reward = getUnclaimedReward(petState.value.dailyGoal)
    commitState(reward ? applyReward({ ...petState.value, dailyGoal }, reward) : { ...petState.value, dailyGoal })
    if (reward) dailyGoalRewardFeedbackState.value = { ...reward, kind: 'late', createdAt: at }
  }

  function applyReward(state: PetState, reward: PetDailyGoalReward): PetState {
    const before = state.growth.level
    const growth = addAffinityExp(addLevelExp(state.growth, reward.exp), reward.affinityExp)
    if (growth.level > before) {
      lastLevelUp.value = { from: before, level: growth.level, unlocks: getNewUnlocks(state, growth.level) }
    }

    return {
      ...state,
      growth,
      island: addCoins(state.island, reward.coins + getLevelUpCoins(before, growth.level)),
    }
  }

  // What another friend already earned for the island is not new.
  function getNewUnlocks(before: PetState, level: number): PetLevelUnlock[] {
    return getLevelUnlocksForTransition(getIslandLevel(before), level)
  }

  function meetFriend(species: PetSpecies, name: string): boolean {
    return changeFriend((state, at) => inviteFriend(state, species, name, at))
  }

  function switchFriend(species: PetSpecies): boolean {
    return changeFriend((state, at) => callFriend(state, species, at))
  }

  function changeFriend(change: (state: PetState, at: number) => PetState | null): boolean {
    settleGoalDay()
    // Whoever goes to rest does so with its needs up to date.
    applyLiveDecay()
    const at = Date.now()
    const next = petState.value && change(petState.value, at)
    if (!next) return false
    // Care still under way was for the other one.
    actionGeneration.value += 1
    latestActionRunId.value += 1
    activeReaction.value = null
    lastCareFeedback.value = null
    pendingPersonalityReveal.value = null
    returnReport.value = null
    lastLevelUp.value = null
    startLiveDecay(at)
    commitState(next)

    return true
  }

  function recordPat(): void {
    settleGoalDay()
    if (!petState.value) return

    const { dailyGoal: before, welcome } = petState.value
    const dailyGoal = progressDailyGoal(before, { type: 'pat' })
    if (welcome && !welcome.patted) commitState({ ...petState.value, dailyGoal, welcome: { ...welcome, patted: true } })
    else if (dailyGoal !== before) commitState({ ...petState.value, dailyGoal })
  }

  function skipGameGoal(): void {
    if (!petState.value) return

    const dailyGoal = replaceGameGoal(petState.value.dailyGoal)
    if (dailyGoal !== petState.value.dailyGoal) commitState({ ...petState.value, dailyGoal })
  }

  // A mini-game round: it cures boredom, and the first rounds of a day help the pet grow.
  function finishMiniGame(score: number, reward: PetDailyGoalReward): void {
    settleGoalDay()
    if (!petState.value) return

    commitState(applyReward({
      ...petState.value,
      dailyGoal: progressDailyGoal(petState.value.dailyGoal, { type: 'round', score }),
      lastPlayedAt: Date.now(),
    }, reward))
  }

  function buyIslandDecor(id: DecorId): boolean {
    const island = petState.value && buyDecor(petState.value.island, id)
    if (!petState.value || !island) return false
    commitState({ ...petState.value, island })

    return true
  }

  // Returns the coins found while visiting a friend; 0 when today's were taken already.
  function receiveVisitGift(): number {
    const before = petState.value
    const island = before && takeVisitGift(before.island, getLocalDateKey())
    if (!before || !island) return 0
    commitState({ ...before, island })

    return island.coins - before.island.coins
  }

  function receiveWelcomeGift(): boolean {
    const opened = petState.value && openWelcomeGift(petState.value)
    if (opened) commitState(opened)

    return Boolean(opened)
  }

  function receivePromisedGift(): boolean {
    const opened = petState.value && openPromisedGift(petState.value)
    if (opened) commitState(opened)

    return Boolean(opened)
  }

  function hearPromise(): void {
    if (petState.value?.promise) commitState({ ...petState.value, promise: { ...petState.value.promise, told: true } })
  }

  function toggleIslandDecor(id: DecorId): void {
    if (petState.value) commitState({ ...petState.value, island: toggleDecor(petState.value.island, id) })
  }

  function exportPetBackup(entitlements: readonly Entitlement[] = []): string | null {
    return petState.value ? encodePetBackup(petState.value, entitlements) : null
  }

  // Replaces the current pet with one from a backup code. Returns the purchases carried
  // in the code, or null for an invalid code.
  function importPetBackup(code: string): Entitlement[] | null {
    const importedAt = Date.now()
    const backup = decodePetBackupWithPurchases(code, importedAt)
    if (!backup) return null

    const imported = backup.state

    actionGeneration.value += 1
    latestActionRunId.value += 1
    activeReaction.value = null
    lastCareFeedback.value = null
    pendingPersonalityReveal.value = null
    returnReport.value = null
    dailyGoalRewardFeedbackState.value = null
    actionLimitRewardFeedbackState.value = null
    startLiveDecay(importedAt)
    const moved = { ...imported, stats: applyOfflineDecay(imported.stats, imported.lastUpdatedAt, importedAt) }
    // Moving browsers is not a special day of its own.
    commitState(moved, moved)

    return backup.entitlements
  }

  function resetPet(): void {
    actionGeneration.value += 1
    latestActionRunId.value += 1
    petState.value = null
    draftSettings.value = { ...DEFAULT_SETTINGS }
    actionCooldowns.value = {
      feed: 0,
      play: 0,
      sleep: 0,
      wash: 0,
    }
    activeReaction.value = null
    lastCareFeedback.value = null
    pendingPersonalityReveal.value = null
    returnReport.value = null
    dailyGoalRewardFeedbackState.value = null
    actionLimitRewardFeedbackState.value = null
    lastLevelUp.value = null
    sidePanelMode.value = 'status'
    lastDecayAt.value = null
    decayCarry.value = { ...EMPTY_DECAY_CARRY }
    storage.clearPetState()
  }

  // Another tab of Tab Pet saved (care, settings, reset). Adopt its state so the two
  // tabs never overwrite each other's progress or double the care limit.
  function handleStorageFromOtherTab(event: StorageEvent): void {
    if (event.key !== PET_STORAGE_KEY && event.key !== null) return

    const at = Date.now()
    const loaded = storage.loadPetStateWithMeta(at)
    now.value = at
    petState.value = loaded.state
    activeReaction.value = null
    startLiveDecay(at, loaded.decayCarry)
  }

  function startLiveDecay(at: number, carry: PetStats | null = null): void {
    lastDecayAt.value = at
    decayCarry.value = carry ? { ...carry } : { ...EMPTY_DECAY_CARRY }
  }

  // Offline time is applied on restore; this keeps stats moving while the tab stays open.
  function applyLiveDecay(at = Date.now()): void {
    if (!petState.value || lastDecayAt.value === null) return

    const elapsed = at - lastDecayAt.value
    if (elapsed <= 0) return

    lastDecayAt.value = at
    const result = accumulateLiveDecay(decayCarry.value, elapsed)
    decayCarry.value = result.carry

    const { delta } = result
    if (delta.fullness === 0 && delta.energy === 0 && delta.cleanliness === 0) return

    const stats = petState.value.stats
    commitState({
      ...petState.value,
      stats: {
        fullness: clampStat(stats.fullness + delta.fullness),
        energy: clampStat(stats.energy + delta.energy),
        cleanliness: clampStat(stats.cleanliness + delta.cleanliness),
      },
    })
  }

  function commitState(nextState: PetState, before: PetState | null = petState.value): void {
    const currentTime = Date.now()
    now.value = currentTime
    const committedState: PetState = {
      ...rememberChanges(before, nextState, currentTime),
      lastUpdatedAt: currentTime,
    }

    petState.value = committedState
    storage.savePetState(committedState, currentTime)
  }

  function scheduleCareAction(callback: () => void): void {
    if (options.scheduleAction) {
      options.scheduleAction(callback)
      return
    }

    if (import.meta.client) {
      window.setTimeout(callback, ACTION_REACTION_HOLD_MS)
      return
    }

    callback()
  }

  function mergePersonalityRevealFeedback(personalityReveal: PersonalityRevealFeedback): void {
    if (!lastCareFeedback.value) {
      pendingPersonalityReveal.value = personalityReveal
      return
    }

    lastCareFeedback.value = {
      ...lastCareFeedback.value,
      personalityReveal,
    }
    pendingPersonalityReveal.value = null
  }

  return {
    petState: readonly(petState),
    activeSettings,
    draftDisguiseTitleId: readonly(draftDisguiseTitleId),
    draftThemeId: readonly(draftThemeId),
    isReady: readonly(isReady),
    petStatus,
    activeSeason,
    dailyGoal,
    streakInfo,
    welcomeStep,
    promisedGift,
    recommendedCareAction,
    recommendedCareRewardPreview,
    levelProgress,
    affinityProgress,
    actionLimitInfo,
    actionCooldowns: readonly(actionCooldowns),
    activeReaction: readonly(activeReaction),
    lastCareFeedback: readonly(lastCareFeedback),
    returnReport: readonly(returnReport),
    dailyGoalRewardFeedback: readonly(dailyGoalRewardFeedbackState),
    lastLevelUp: readonly(lastLevelUp),
    actionLimitRewardFeedback,
    sidePanelMode: readonly(sidePanelMode),
    storageError: storage.storageError,
    restorePet,
    unreadableSave,
    initializePet,
    applyLiveDecay,
    performAction,
    updatePetName,
    updatePetSettings,
    setSidePanelMode,
    isActionCoolingDown,
    setDisguiseTitle,
    setTheme,
    grantRewardedAdActions,
    claimDailyGoalReward,
    finishMiniGame,
    meetFriend,
    switchFriend,
    recordPat,
    skipGameGoal,
    buyIslandDecor,
    toggleIslandDecor,
    receiveVisitGift,
    receiveWelcomeGift,
    receivePromisedGift,
    hearPromise,
    exportPetBackup,
    importPetBackup,
    resetPet,
  }
}

function usePetClock(now: Ref<number>, onTick: () => void): void {
  if (!import.meta.client || !getCurrentInstance()) return

  onMounted(() => {
    clockTickHandler = onTick
    now.value = Date.now()
    clockSubscriberCount += 1

    if (clockIntervalId !== null) return

    clockIntervalId = window.setInterval(() => {
      now.value = Date.now()
      clockTickHandler?.()
    }, CLOCK_UPDATE_INTERVAL_MS)
  })

  onBeforeUnmount(() => {
    clockSubscriberCount = Math.max(0, clockSubscriberCount - 1)
    if (clockSubscriberCount > 0 || clockIntervalId === null) return

    window.clearInterval(clockIntervalId)
    clockIntervalId = null
    clockTickHandler = null
  })
}

function getRestAwareRecommendation(stats: PetStats, status: PetStatus) {
  const recommendation = getRecommendedCareAction({ stats, status })

  return isPetRestingFromCare(recommendation, stats) ? null : recommendation
}

function isSidePanelMode(mode: unknown): mode is SidePanelMode {
  return mode === 'status' || mode === 'settings'
}

function getStatChanges(before: PetStats, after: PetStats): PetStats {
  return {
    fullness: after.fullness - before.fullness,
    energy: after.energy - before.energy,
    cleanliness: after.cleanliness - before.cleanliness,
  }
}

function getValidSettingsPatch(settings: Partial<PetSettings>): Partial<PetSettings> {
  const nextSettings: Partial<PetSettings> = {}

  if (settings.titleMode === 'status' || settings.titleMode === 'disguise') {
    nextSettings.titleMode = settings.titleMode
  }

  if (settings.titleVisibility === 'inactive-only' || settings.titleVisibility === 'always') {
    nextSettings.titleVisibility = settings.titleVisibility
  }

  if (isDisguiseTitleId(settings.disguiseTitleId)) {
    nextSettings.disguiseTitleId = settings.disguiseTitleId
  }

  if (typeof settings.customDisguiseTitle === 'string') {
    nextSettings.customDisguiseTitle = settings.customDisguiseTitle
  }

  if (typeof settings.titleAnimationEnabled === 'boolean') {
    nextSettings.titleAnimationEnabled = settings.titleAnimationEnabled
  }

  if (isThemeId(settings.themeId)) {
    nextSettings.themeId = settings.themeId
  }

  if (settings.outfit === null || isPetOutfitId(settings.outfit)) {
    nextSettings.outfit = settings.outfit
  }

  if (typeof settings.careNotifications === 'boolean') {
    nextSettings.careNotifications = settings.careNotifications
  }

  return nextSettings
}
