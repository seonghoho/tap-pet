import type { AppLocale } from '~/types/i18n'

export type PetSpecies = 'cat' | 'dog' | 'hedgehog' | 'rabbit' | 'penguin' | 'hamster'

export type PetOutfitId =
  | 'party-hat'
  | 'ribbon'
  | 'scarf'
  | 'glasses'
  | 'gat'
  | 'flower-crown'
  | 'straw-hat'
  | 'saekdong'
  | 'pumpkin-hat'
  | 'santa-hat'

export type SeasonEventId = 'seollal' | 'blossom' | 'summer' | 'chuseok' | 'harvest' | 'christmas'

export type PetNeedStatus = 'fine' | 'hungry' | 'sleepy' | 'dirty' | 'bored'
export type PetDisplayStatus = PetNeedStatus | 'happy' | 'excited'
export type PetStatus = PetDisplayStatus

export type PetAction = 'feed' | 'play' | 'sleep' | 'wash'
export type PetPersonality = 'calm' | 'hungry' | 'playful' | 'sleepy' | 'neat'
export type PetStatKey = keyof PetStats
export type PetCareRecommendationReason = 'need' | 'lowest-stat'

export type PetCareRecommendation = {
  action: PetAction
  reason: PetCareRecommendationReason
  status: PetStatus
  statKey?: PetStatKey
}

export type ThemeId = 'system' | 'light' | 'dark'

export type DisguiseTitleId =
  | 'project-dashboard'
  | 'quarterly-report'
  | 'inbox'
  | 'analytics'
  | 'untitled-document'
  | 'meeting-notes'
  | 'roadmap'
  | 'kpi-review'
  | 'sprint-board'
  | 'client-notes'

export type TitleMode = 'status' | 'disguise'
export type TitleVisibility = 'inactive-only' | 'always'

export type PetStats = {
  fullness: number
  energy: number
  cleanliness: number
}

export type PetGrowth = {
  level: number
  exp: number
  affinityExp: number
}

export type PetSettings = {
  titleMode: TitleMode
  titleVisibility: TitleVisibility
  disguiseTitleId: DisguiseTitleId
  customDisguiseTitle: string
  titleAnimationEnabled: boolean
  themeId: ThemeId
  careNotifications?: boolean
  outfit?: PetOutfitId | null
}

export type PetActionLimit = {
  windowStartedAt: number
  used: number
  bonusUses: number
  // Local date key of the day the one-a-day recharge was used.
  rechargedOn?: string
}

export type PetActionLimitInfo = {
  used: number
  limit: number
  remaining: number
  resetAt: number
  windowMs: number
  canRecharge: boolean
}

export type PetActionLimitRewardFeedback = {
  addedUses: number
  createdAt: number
}

export type PetPersonalityState = {
  personality: PetPersonality | null
  earlyActionCounts: Record<PetAction, number>
  assignedAt: number | null
}

export type PetPersonalityBonus = {
  personality: PetPersonality
  action: PetAction
  expBonus: number
  affinityBonus: number
}

export type PetCareFeedback = {
  action: PetAction
  statChanges: PetStats
  gainedExp: number
  gainedAffinityExp: number
  didLevelUp: boolean
  didAffinityLevelUp: boolean
  wasReduced: boolean
  createdAt: number
  levelUnlocks?: readonly PetLevelUnlock[]
  personalityReveal?: {
    personality: PetPersonality
    reasonActionCounts: Record<PetAction, number>
  }
  personalityBonus?: PetPersonalityBonus
  // Set when this care earned a season stamp.
  season?: { stamps: number, gift: PetSeasonGift | null }
  // Set when this care brought a gift for caring day after day.
  streakGift?: PetGift
}

export type PetReturnReportBucket = 'short' | 'medium' | 'long' | 'capped'

export type PetReturnReport = {
  id: string
  elapsedMs: number
  bucket: PetReturnReportBucket
  status: PetStatus
  primaryStat: PetStatKey
  recommendedAction?: PetAction
  createdAt: number
}

export type PetDailyGoalId =
  | 'recommended-care'
  | 'care-four'
  | 'play-twice'
  | 'wash-once'
  | 'pat-five'
  | 'game-round'
  | 'game-twice'
  | 'game-score'

export type PetDailyGoal = {
  id: PetDailyGoalId
  progress: number
  claimedAt: number | null
}

export type PetDailyGoalState = {
  dateKey: string
  goals: PetDailyGoal[]
}

export type PetDailyGoalReward = {
  coins: number
  exp: number
  affinityExp: number
}

// `late` marks yesterday's rewards, paid out automatically on the next visit.
export type PetDailyGoalRewardFeedback = PetDailyGoalReward & {
  kind: 'goal' | 'all' | 'late'
  createdAt: number
}

export type DecorSlot = 'garden' | 'yard' | 'roof' | 'season' | 'sky'

export type DecorId =
  | 'garden-picnic'
  | 'garden-pond'
  | 'garden-campfire'
  | 'yard-pinwheel'
  | 'yard-snowman'
  | 'yard-tent'
  | 'roof-mint'
  | 'roof-lavender'
  | 'roof-honey'
  | 'season-blossom'
  | 'season-autumn'
  | 'season-snow'
  | 'sky-balloon'
  | 'sky-rainbow'
  | 'sky-whale'
  | 'garden-tteokguk'
  | 'garden-tulips'
  | 'garden-watermelon'
  | 'sky-moon'
  | 'yard-pumpkins'
  | 'yard-tree'
  | 'yard-swing'
  | 'sky-star'

export type PetIsland = {
  coins: number
  owned: readonly DecorId[]
  placed: Partial<Record<DecorSlot, DecorId>>
  // The last day a friend's island gave a visiting gift.
  giftOn?: string
}

export type PetSeason = {
  // The event these stamps belong to, e.g. christmas-2026.
  key: string | null
  stamps: number
  lastStampOn: string | null
  // Season clothes earned so far, from every event.
  outfits: readonly PetOutfitId[]
}

export type PetGift =
  | { kind: 'decor', decor: DecorId }
  | { kind: 'coins', coins: number }

export type PetSeasonGift = PetGift | { kind: 'outfit', outfit: PetOutfitId }

export type PetLevelUnlockId =
  | 'room-frame'
  | 'favicon-bright-accent'
  | 'habitat-reaction-spark'
  | 'room-lamp'
  | 'room-plant'
  | 'room-lights'
  | 'room-mailbox'
  | 'room-butterflies'
  | 'room-topper'
  | 'room-fireflies'

export type PetLevelUnlockCategory = 'room' | 'favicon' | 'habitat'

export type PetLevelUnlock = {
  id: PetLevelUnlockId
  requiredLevel: number
  category: PetLevelUnlockCategory
}

export type PetState = {
  species: PetSpecies
  name: string
  stats: PetStats
  growth: PetGrowth
  settings: PetSettings
  actionLimit: PetActionLimit
  dailyGoal: PetDailyGoalState
  personality: PetPersonalityState
  streak: PetStreak
  island: PetIsland
  season: PetSeason
  // Only while the first minute with a new friend is not finished (utils/petWelcome.ts).
  welcome?: PetWelcome
  // A gift for coming back tomorrow (utils/petPromise.ts).
  promise?: PetPromise
  // Friends who live here too but are resting (utils/petFriends.ts).
  friends?: PetFriend[]
  // Special days, oldest first (utils/petMemory.ts).
  memories?: PetMemory[]
  lastUpdatedAt: number
  lastPlayedAt: number
}

export type PetFriend = {
  species: PetSpecies
  name: string
  stats: PetStats
  growth: PetGrowth
  personality: PetPersonalityState
  outfit: PetOutfitId | null
  // How long ago it had played when it went to rest.
  sincePlay: number
}

export type PetMemory = {
  kind: 'met' | 'nature' | 'level' | 'streak' | 'season'
  // The local date, e.g. 2026-12-25.
  on: string
  // Who was out that day, and what it wore.
  species: PetSpecies
  outfit?: PetOutfitId
  // The level, the days in a row, the personality, or the season's key.
  value?: number | string
}

// The local date it was made on, and whether its person has been told.
export type PetPromise = { madeOn: string, told: boolean }

export type PetWelcome = { patted: boolean, cared: boolean }

export type PetStreak = {
  current: number
  best: number
  lastCareDateKey: string | null
  // The highest milestone a gift was given for (utils/petStreakGift.ts).
  gifted?: number
}

export type StoredPetState = PetState & {
  version: number
}

export type DisguiseTitlePreset = {
  id: DisguiseTitleId
  values: Record<AppLocale, string>
  // Part of the work-title pack; selectable once that pack is owned.
  premium?: boolean
}
