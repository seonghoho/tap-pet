<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isSuggestedName } from '~/constants/petNames'
import { useHead } from '#app'
import type { DecorId, PetAction, PetDailyGoalId, PetOutfitId, PetSettings, PetSpecies, PetState, PetStatus } from '~/types/pet'
import { facePath } from '~/utils/petArt'
import { getDisguiseTitleValue, getTabPresentation, svgToDataUrl } from '~/utils/tabPresentation'
import { isGoalComplete } from '~/utils/petDailyGoal'
import { getDecor, getLevelUpCoins } from '~/utils/petIsland'
import { type PetLevelUnlock, getAvailableLevelUnlocks } from '~/utils/petLevelUnlocks'
import { countFriends, getFriendPrice, getIslandLevel } from '~/utils/petFriends'
import { pickVoiceLine } from '~/utils/petVoice'
import { canWear } from '~/utils/petSeason'
import { resolveThemeId } from '~/utils/theme'
import type { PhotoView } from '~/components/PhotoMode.vue'
import { type Frame, getViewfinder } from '~/utils/islandPhoto'
import { STREAK_MILESTONES } from '~/utils/petMemory'
import { isSpeedCheck } from '~/utils/speedCheck'
import { FRIEND_PRICES } from '~/constants/island'
import { SEASON_STAMPS } from '~/constants/seasons'
import { GAME_IDS, type GameId } from '~/game/round'
import { GAME_RECORD_KEY, bestOf, normalizeGameRecord, recordRound } from '~/utils/gameRecord'
import { type Challenge, type IslandView, readChallenge, readInviteSpecies, readIsland, readLinkPath, takeChallengerName, withoutChallenge } from '~/utils/shareLink'
import type { CareNotificationContent } from '~/composables/useCareNotifications'
import type { Celebration } from '~/components/CelebrationCard.vue'
import type { RoundOutcome, RoundWorld } from '~/components/MiniGame.vue'


const linkPath = readLinkPath(useRequestURL().pathname)
const pet = usePetStore()
const shop = useEntitlements()
const purchases = usePurchases()
const purchaseNoticeText = computed(() => {
  const notice = purchases.notice.value
  if (!notice) return ''

  const name = notice.productId ? messages.value.shop.products[notice.productId].name : ''
  if (notice.kind === 'success') return messages.value.shop.success.replace('{name}', name)

  const failed = notice.message ? `${messages.value.shop.failed} (${notice.message})` : messages.value.shop.failed

  return notice.orderId ? `${failed} ${messages.value.shop.restoreWithOrderId.replace('{orderId}', notice.orderId)}` : failed
})
const { locale, messages, restoreLocale, setLocale } = useLocale()
const prefersDark = ref(false)
const isDocumentVisible = ref(true)
type SheetId = 'goal' | 'grow' | 'closet' | 'settings'
const sheet = ref<SheetId | null>(null)
const browsing = ref<PetSpecies>('cat')
// An outfit being tried on in the closet; undefined means "wear what is saved".
const tryOn = ref<PetOutfitId | null | undefined>(undefined)
// The dress-up sheet has two sides: the island and the wardrobe.
const dressing = ref<'island' | 'outfit'>('island')
// The grow sheet: the friend who is out, or everyone.
const growing = ref<'grow' | 'friends' | 'album'>('grow')
const tryDecor = ref<DecorId | null>(null)
const world = ref<RoundWorld & { stroke: () => void, celebrateCare: () => void, takePhoto: (frame: Frame) => HTMLCanvasElement | null } | null>(null)
const isWorldLive = ref(false)
// The 3D scene is up, or known never to come: time for whatever can wait.
const isSettled = ref(false)
const isPlaying = ref(false)
const isRoundRunning = ref(false)
// The camera is out: near the friends, or the whole island.
const photoView = ref<PhotoView | null>(null)
// A friend's dare from the link; it opens the game as soon as there is a pet and a world.
const challenge = ref<Challenge | null>(null)
// A friend's island, opened from a link they sent.
const visit = ref<IslandView | null>(null)
const visitGift = ref(0)
const gameRecord = ref(normalizeGameRecord(null))
// Someone who plays has not tried the round of this week yet.
const hasPlayed = computed(() => GAME_IDS.some((game) => bestOf(gameRecord.value, game) > 0))
const isWeekNew = computed(() => gameRecord.value.week.best === 0 && hasPlayed.value)
let afterGame: Celebration | null = null
let waiting: Celebration[] = []
const seenSeason = ref('')
const hasSeenBook = ref(false)
const { playSound, restoreSound } = useSound()
const viewport = ref({ width: 1280, height: 800 })
const isTouch = ref(false)
// On a phone, notices sit above the care buttons and the friend moves up to make room.
const notices = ref<HTMLElement | null>(null)
const noticeHeight = ref(0)
const voiceSeed = ref(0)
const flashLine = ref('')
const rewards = ref<string[]>([])
let flashTimer: ReturnType<typeof setTimeout> | null = null
let voiceTimer: ReturnType<typeof setInterval> | null = null
let strokeCount = 0
const invitedSpecies = ref<PetSpecies | null>(null)
const celebration = ref<Celebration | null>(null)
// The streak as it was when the page loaded. Restoring a pet moves the streak from 0
// to N in one go; that is not an extension, so we compare against this baseline.
let seenStreak: number | null = null

const BOOK_SEEN_KEY = 'tab-pet:friends-seen'
const SEASON_SEEN_KEY = 'tab-pet:season-seen'
let colorSchemeQuery: MediaQueryList | null = null

// Set by /?check=speed, which leaves the friend living here alone.
const isSpeedChecking = ref(false)

onMounted(() => {
  isSpeedChecking.value = isSpeedCheck(window.location.search)
  if (isSpeedChecking.value) return
  // The special address was for the chat app's preview; from here on the game lives at /.
  if (linkPath) window.history.replaceState(window.history.state, '', `/${window.location.search}${window.location.hash}`)
  restoreLocale()
  shop.restoreEntitlements()
  pet.restorePet()
  void purchases.handleCheckoutReturn()
  seenStreak = pet.streakInfo.value?.current ?? 0
  const openedFrom = new URLSearchParams(window.location.search).get('utm_source')
  if (openedFrom === 'homescreen' || openedFrom === 'push') trackEvent('app_opened', { from: openedFrom })
  invitedSpecies.value = readInviteSpecies(window.location.search)
  if (invitedSpecies.value) {
    trackEvent('invite_landed', { species: invitedSpecies.value, has_pet: Boolean(pet.petState.value) })
  }
  restoreSound()
  try {
    seenSeason.value = localStorage.getItem(SEASON_SEEN_KEY) ?? ''
    hasSeenBook.value = localStorage.getItem(BOOK_SEEN_KEY) === '1'
  } catch {
    // Blocked storage: the greeting simply shows.
  }
  try {
    gameRecord.value = normalizeGameRecord(JSON.parse(localStorage.getItem(GAME_RECORD_KEY) ?? 'null'))
  } catch {
    // No readable record: start from zero.
  }
  challenge.value = readChallenge(window.location.search, takeChallengerName())
  if (challenge.value) trackEvent('challenge_landed', { has_pet: Boolean(pet.petState.value) })
  startVisit()
  if (invitedSpecies.value) browsing.value = invitedSpecies.value
  isTouch.value = window.matchMedia('(hover: none) and (pointer: coarse)').matches
  measure()
  window.addEventListener('resize', measure)
  voiceSeed.value = Math.floor(Math.random() * 1000)
  voiceTimer = setInterval(() => {
    voiceSeed.value += 1
  }, 14000)
  isDocumentVisible.value = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', handleVisibilityChange)

  colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
  prefersDark.value = colorSchemeQuery.matches
  colorSchemeQuery.addEventListener('change', handleColorSchemeChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  if (voiceTimer) clearInterval(voiceTimer)
  if (flashTimer) clearTimeout(flashTimer)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  colorSchemeQuery?.removeEventListener('change', handleColorSchemeChange)
  colorSchemeQuery = null
})

const currentPet = computed(() => pet.petState.value)
const effectiveStatus = computed<PetStatus>(() => pet.petStatus.value ?? 'happy')
// Outfits only show while they are owned (e.g. not after site data was cleared).
const effectiveSettings = computed<PetSettings>(() => {
  const settings = currentPet.value?.settings ?? pet.activeSettings.value

  return settings.outfit && !isMine(settings.outfit) ? { ...settings, outfit: null } : settings
})
const ownedOutfit = computed(() => effectiveSettings.value.outfit ?? null)
const resolvedThemeId = computed(() => resolveThemeId(effectiveSettings.value.themeId, prefersDark.value))
const petFace = usePetFace(computed(() => ({
  species: currentPet.value?.species ?? 'cat',
  status: effectiveStatus.value,
  outfit: currentPet.value ? ownedOutfit.value : null,
})), isSettled)
const tabPresentation = computed(() =>
  getTabPresentation({
    species: currentPet.value?.species,
    status: effectiveStatus.value,
    settings: effectiveSettings.value,
    themeId: resolvedThemeId.value,
    locale: locale.value,
    isDocumentVisible: isDocumentVisible.value,
    level: currentPet.value?.growth.level,
    face: petFace.value,
  }),
)
const backupCode = computed(() => (currentPet.value ? pet.exportPetBackup(shop.entitlements.value) : null))
const faviconDataUrl = computed(() => svgToDataUrl(tabPresentation.value.faviconSvg))
const stageStatus = computed<PetStatus>(() => (currentPet.value && !visit.value ? effectiveStatus.value : 'happy'))
const stageSpecies = computed<PetSpecies>(() => visit.value?.species ?? currentPet.value?.species ?? browsing.value)
const stageOutfit = computed(() => (visit.value ? visit.value.outfit : currentPet.value ? shownOutfit.value : null))
const shownOutfit = computed(() => (tryOn.value === undefined ? ownedOutfit.value : tryOn.value))
const unlockIds = computed(() => getAvailableLevelUnlocks(visit.value?.topLevel ?? (currentPet.value ? getIslandLevel(currentPet.value as PetState) : 1)).map((unlock) => unlock.id))
const isWide = computed(() => viewport.value.width >= 860)
const canClaim = computed(() => pet.dailyGoal.value?.goals.some((goal) => isGoalComplete(goal) && goal.claimedAt === null) ?? false)
const shownDecor = computed(() => {
  const mood = pet.activeSeason.value?.mood
  const placed = { ...(mood ? { season: mood } : {}), ...(visit.value ?? currentPet.value?.island)?.placed }
  const trying = getDecor(tryDecor.value)

  return trying ? { ...placed, [trying.slot]: trying.id } : placed
})
// Clothes from the shop go back when they are no longer paid for.
const ownMates = computed(() => (currentPet.value?.friends ?? []).map(({ species, outfit }) => ({ species, outfit: outfit && isMine(outfit) ? outfit : null })))
// What a link to this island would show.
const ownIsland = computed<IslandView | null>(() => {
  const own = currentPet.value

  return own && {
    species: own.species,
    name: own.name,
    level: own.growth.level,
    outfit: ownedOutfit.value,
    placed: own.island.placed,
    mates: ownMates.value,
    topLevel: getIslandLevel(own as PetState),
  }
})
const namesHere = computed(() => {
  const own = currentPet.value as PetState | null

  return Object.fromEntries((own ? [own, ...(own.friends ?? [])] : []).map(({ species, name }) => [species, name]))
})
const household = computed(() => {
  const own = currentPet.value as PetState | null
  if (!own?.friends?.length || !ownIsland.value) return null

  return { island: ownIsland.value, names: [own.name, ...own.friends.map(({ name }) => name)], isComplete: getFriendPrice(own) === null }
})
const restingMates = computed(() => visit.value?.mates ?? ownMates.value)
const isDecorating = computed(() => sheet.value === 'closet' && dressing.value === 'island')
const canvasLabel = computed(() =>
  visit.value
    ? messages.value.visit.title.replace('{name}', visit.value.name || messages.value.minigame.someone)
    : currentPet.value
    ? messages.value.game.canvasLabel.replace('{name}', currentPet.value.name).replace('{status}', messages.value.status.labels[effectiveStatus.value])
    : messages.value.species[browsing.value].label,
)
const viewfinder = computed(() => getViewfinder(viewport.value))
// The part of the screen the interface covers; the camera frames the pet in what is left.
const insets = computed(() => {
  const { height } = viewport.value
  // Side room as well, so a phone shows the island from shore to shore.
  if (visit.value) return { top: 70, right: 44, bottom: 290, left: 44 }
  if (!currentPet.value) {
    return isWide.value
      ? { top: 140, right: 480, bottom: 60, left: 40 }
      : { top: 104, right: 0, bottom: Math.min(452, height * 0.55), left: 0 }
  }
  if (photoView.value) {
    const { x, y, width, height: tall } = viewfinder.value

    return { top: y, right: viewport.value.width - x - width, bottom: height - y - tall, left: x }
  }
  if (isRoundRunning.value) return { top: 70, right: 0, bottom: 10, left: 0 }
  if (celebration.value || isPlaying.value) {
    return isWide.value
      ? { top: 110, right: 460, bottom: 60, left: 0 }
      : { top: 100, right: 0, bottom: Math.min(420, height * (isPlaying.value ? 0.62 : 0.5)), left: 0 }
  }
  if (sheet.value) {
    return isWide.value
      ? { top: 90, right: 440, bottom: isDecorating.value ? 190 : 60, left: 0 }
      : { top: 96, right: 76, bottom: height * 0.57, left: 0 }
  }

  if (isWide.value) return { top: 100, right: 0, bottom: 170, left: 0 }
  // Small phones keep a friend of a good size; there the notice may cover its feet.
  const room = Math.max(0, height - 130 - 190 - 250)

  return { top: 130, right: 0, bottom: 190 + Math.min(noticeHeight.value, room), left: 0 }
})
// After the gift, the new friend asks to play. Nobody is held to it: it lasts for this visit.
const wantsGame = ref(false)
const isAskingToPlay = computed(() => wantsGame.value && isWorldLive.value && !visit.value)
const guideLine = computed(() => {
  const step = pet.welcomeStep.value ?? (isAskingToPlay.value ? 'game' : null)

  return step ? messages.value.welcome[step].replace('{name}', currentPet.value?.name ?? '') : ''
})
const recommendedAction = computed<PetAction | null>(() =>
  pet.recommendedCareAction.value?.action ?? (pet.welcomeStep.value === 'care' ? 'feed' : null),
)
const speech = computed(() =>
  flashLine.value || (visit.value && messages.value.visit.hello) || guideLine.value || pickVoiceLine({
    pools: messages.value.voice,
    status: effectiveStatus.value,
    hour: new Date().getHours(),
    seed: voiceSeed.value,
  }),
)
// Pointed out once: the first time there are coins enough for a second friend.
const canMeetFirst = computed(() => {
  const own = currentPet.value

  return Boolean(own && !own.friends?.length && !hasSeenBook.value && own.island.coins >= FRIEND_PRICES[0]!)
})
const menu = computed(() => [
  { id: 'goal' as const, icon: 'gift', label: messages.value.game.goal, alert: canClaim.value },
  { id: 'grow' as const, icon: 'grow', label: messages.value.game.grow, alert: canMeetFirst.value },
  { id: 'closet' as const, icon: 'closet', label: messages.value.game.closet, alert: false },
  { id: 'settings' as const, icon: 'settings', label: messages.value.game.settings, alert: false },
])
const isHudHidden = computed(() => Boolean(celebration.value) || isPlaying.value || Boolean(photoView.value))
const activeMenu = computed(() => menu.value.find((item) => item.id === sheet.value) ?? null)

// Until the saved friend is read, the tab keeps the title it was given while loading (nuxt.config.ts).
const tabTitle = computed(() => {
  if (currentPet.value) return tabPresentation.value.title

  return import.meta.client && !pet.isReady.value ? document.title : messages.value.app.title
})
useTabTitle({
  title: tabTitle,
  animationEnabled: computed(() => effectiveSettings.value.titleAnimationEnabled),
  isDocumentVisible,
})
// Whatever the tab shows stays until the face is here.
useFavicon(computed(() => (petFace.value ? tabPresentation.value.faviconSvg : '')))
useCareNotifications({
  status: computed(() => (currentPet.value ? pet.petStatus.value : null)),
  settings: effectiveSettings,
  isDocumentVisible,
  iconUrl: faviconDataUrl,
  getContent: getNotificationContent,
  onShown: (status) => {
    trackEvent('notification_shown', { status })
    // It has called already; leaving plans the next one.
    push.cancel()
  },
})
const push = usePush({
  isOn: computed(() => Boolean(currentPet.value) && effectiveSettings.value.careNotifications === true),
  pet: currentPet,
  icon: computed(() => (effectiveSettings.value.titleMode === 'disguise' ? undefined : '/app/icon-192.png')),
  getContent: getNotificationContent,
})

watch(notices, (element, _previous, onCleanup) => {
  noticeHeight.value = 0
  if (!element) return
  const observer = new ResizeObserver(() => {
    noticeHeight.value = element.offsetHeight ? element.offsetHeight + 10 : 0
  })
  observer.observe(element)
  onCleanup(() => observer.disconnect())
})
watch(
  () => pet.welcomeStep.value,
  (step, previous) => {
    if (step && previous) trackEvent('welcome_step', { done: previous })
  },
)
watch(
  () => pet.streakInfo.value?.current ?? 0,
  (days) => {
    if (seenStreak === null) return
    const extended = days > seenStreak
    seenStreak = days
    if (!extended) return

    if (days > 1) trackEvent('streak_extended', { days })
    const gift = pet.lastCareFeedback.value?.streakGift
    if (gift) trackEvent('streak_gift', { days, gift: gift.kind === 'decor' ? gift.decor : 'coins' })
    if ((gift || STREAK_MILESTONES.includes(days)) && !celebration.value) {
      const isStored = gift?.kind === 'decor' && !Object.values(currentPet.value?.island.placed ?? {}).includes(gift.decor)
      showCelebration({ kind: 'streak', days, gift, isStored })
    }
  },
)
watch(
  () => pet.lastCareFeedback.value,
  (feedback) => {
    if (!feedback) {
      rewards.value = []
      return
    }
    const { stats, careFeedback, personality } = messages.value
    const nature = feedback.personalityReveal?.personality
    rewards.value = [
      feedback.gainedExp > 0 ? `${stats.exp} +${feedback.gainedExp}` : '',
      feedback.gainedAffinityExp > 0 ? `${stats.affinity} +${feedback.gainedAffinityExp}` : '',
      feedback.didAffinityLevelUp ? careFeedback.affinityUp : '',
      feedback.season ? messages.value.season.reward.replace('{count}', String(feedback.season.stamps)).replace('{total}', String(SEASON_STAMPS)) : '',
      nature ? `${personality.revealLabel}: ${personality.personalities[nature].name}` : '',
    ].filter(Boolean)
    world.value?.celebrateCare()
    say(careFeedback.done[feedback.action], 3200)
  },
)
// A level up always gets its own card (it wins over a streak card shown at the same time).
watch(
  () => pet.lastCareFeedback.value,
  (feedback) => {
    if (!feedback?.didLevelUp) return

    const level = pet.petState.value?.growth.level ?? 1
    // A gift is never skipped, only shown a little later.
    if (celebration.value?.kind === 'streak' && celebration.value.gift) waiting.push(celebration.value)
    showCelebration(levelCelebration(level - 1, level, feedback.levelUnlocks ?? []))
  },
)
// A season gift waits behind any other card from the same care.
watch(
  () => pet.lastCareFeedback.value,
  (feedback) => {
    if (!feedback?.season) return
    const { stamps, gift } = feedback.season
    trackEvent('season_stamp', { season: pet.activeSeason.value?.id ?? 'none', stamps })
    if (!gift) return
    // Straight on, unless something else is being worn.
    if (gift.kind === 'outfit' && !ownedOutfit.value) pet.updatePetSettings({ outfit: gift.outfit })
    const card: Celebration = { kind: 'season', stamps, gift }
    if (celebration.value || isPlaying.value) waiting.push(card)
    else showCelebration(card)
  },
)
// Goals and the mini game can finish a level too; mid-game the card waits for the end.
watch(
  () => pet.lastLevelUp.value,
  (levelUp) => {
    if (!levelUp) return
    const card = levelCelebration(levelUp.from, levelUp.level, levelUp.unlocks)
    if (isPlaying.value) afterGame = card
    else showCelebration(card)
  },
)
// Yesterday's uncollected goals, paid out on the way in.
watch(
  () => pet.dailyGoalRewardFeedback.value,
  (feedback) => {
    if (feedback?.kind !== 'late') return
    say(messages.value.dailyGoal.late.replace('{coins}', String(feedback.coins)).replace('{exp}', String(feedback.exp)), 6000)
  },
)

function levelCelebration(from: number, level: number, unlocks: readonly PetLevelUnlock[]): Celebration {
  return {
    kind: 'level',
    level,
    unlockNames: unlocks.map((unlock) => messages.value.levelUnlocks.rewards[unlock.id].name),
    coins: getLevelUpCoins(from, level),
  }
}

function showCelebration(next: Celebration): void {
  celebration.value = next
  sheet.value = null
  playSound('cheer')
  world.value?.cheer()
  trackEvent('celebration_shown', { kind: next.kind, value: next.kind === 'level' ? next.level : next.kind === 'streak' ? next.days : next.kind === 'friend' ? next.count : next.stamps })
}

function closeCelebration(): void {
  celebration.value = null
  const next = waiting.shift()
  if (next) showCelebration(next)
}

function openSeason(): void {
  hideSeasonNotice()
  openSheet('goal')
}

function hideSeasonNotice(): void {
  seenSeason.value = pet.activeSeason.value?.key ?? ''
  try {
    localStorage.setItem(SEASON_SEEN_KEY, seenSeason.value)
  } catch {
    // It greets again next visit.
  }
}
watch(
  () => pet.returnReport.value,
  (report) => {
    if (report) trackEvent('return_visit', { bucket: report.bucket, status: report.status })
  },
)
useHead(() => ({
  htmlAttrs: {
    lang: locale.value,
  },
}))
if (linkPath) {
  const { kind, species } = linkPath
  const copy = computed(() => messages.value.linkPreview[kind])
  const title = computed(() => copy.value.title.replace('{species}', messages.value.species[species].label))
  const image = `${String(useRuntimeConfig().public.previewOrigin)}/og/${kind}-${species}.jpg`
  useSeoMeta({
    ogTitle: title,
    ogDescription: () => copy.value.description,
    ogImage: image,
    ogImageAlt: title,
    twitterTitle: title,
    twitterImage: image,
  })
}

function handleSpeciesSelect(species: PetSpecies, name: string): void {
  if (isTouch.value) pet.updatePetSettings({ titleMode: 'status' })
  pet.initializePet(species)
  pet.updatePetName(name)
  trackEvent('pet_created', {
    species,
    title_mode: effectiveSettings.value.titleMode,
    custom_name: !isSuggestedName(name, species),
    source: invitedSpecies.value ? 'invite' : 'direct',
    invited_same_species: invitedSpecies.value === species,
  })
}

function handleAction(action: PetAction): void {
  const recommended = pet.recommendedCareAction.value?.action === action
  const usedBefore = pet.actionLimitInfo.value.used
  pet.performAction(action)
  if (pet.actionLimitInfo.value.used === usedBefore) return

  playSound(action)

  trackEvent('care_performed', {
    action,
    recommended,
    level: currentPet.value?.growth.level ?? 1,
  })
  if (pet.actionLimitInfo.value.remaining === 0) {
    trackEvent('care_limit_reached', { level: currentPet.value?.growth.level ?? 1 })
  }
}

function handleRecharge(): void {
  const before = pet.actionLimitInfo.value.limit
  pet.grantRewardedAdActions()
  if (pet.actionLimitInfo.value.limit > before) trackEvent('care_recharge_used', {})
}

function handleClaimDailyGoal(id: PetDailyGoalId): void {
  pet.claimDailyGoalReward(id)
  const feedback = pet.dailyGoalRewardFeedback.value
  if (!feedback || feedback.kind === 'late') return
  playSound('gold')
  trackEvent('daily_goal_claimed', { streak: pet.streakInfo.value?.current ?? 0, goal: id, all: feedback.kind === 'all' })
}

function handleBuyDecor(id: DecorId): void {
  if (!pet.buyIslandDecor(id)) return
  tryDecor.value = null
  playSound('cheer')
  world.value?.cheer()
  trackEvent('decor_bought', { item: id, coins_left: currentPet.value?.island.coins ?? 0 })
}

watch(() => sheet.value === 'grow' && growing.value === 'friends', (isOpen) => {
  if (!isOpen || hasSeenBook.value) return
  hasSeenBook.value = true
  try {
    localStorage.setItem(BOOK_SEEN_KEY, '1')
  } catch {
    // It is pointed out again next visit.
  }
})

function handleInvite(species: PetSpecies, name: string): void {
  if (!pet.meetFriend(species, name)) return
  const friends = countFriends(currentPet.value as PetState)
  trackEvent('friend_invited', { species, friends, coins_left: currentPet.value?.island.coins ?? 0 })
  showCelebration({ kind: 'friend', count: friends, total: FRIEND_PRICES.length + 1 })
}

function handleCall(species: PetSpecies): void {
  if (!pet.switchFriend(species)) return
  openSheet(null)
  world.value?.cheer()
  say(messages.value.friends.back, 4000)
  trackEvent('friend_called', { species, friends: countFriends(currentPet.value as PetState) })
}

function handleToggleDecor(id: DecorId): void {
  tryDecor.value = null
  playSound('tap')
  pet.toggleIslandDecor(id)
}

// The gift pays for one thing, so the shop opens with one already on show.
function openGift(): void {
  if (!pet.receiveWelcomeGift()) return
  trackEvent('welcome_step', { done: 'gift' })
  wantsGame.value = !hasPlayed.value
  openIslandShop()
  playSound('gold')
  tryDecor.value = 'garden-picnic'
}

// Already standing on the island; the shop steps back to show it.
function openPromise(): void {
  if (!pet.receivePromisedGift()) return
  trackEvent('tomorrow_gift_opened', { streak: pet.streakInfo.value?.current ?? 0 })
  openIslandShop()
  playSound('cheer')
  world.value?.cheer()
}

function openIslandShop(): void {
  dressing.value = 'island'
  if (sheet.value !== 'closet') openSheet('closet')
}

function say(line: string, ms: number): void {
  flashLine.value = line
  if (flashTimer) clearTimeout(flashTimer)
  flashTimer = setTimeout(() => {
    flashLine.value = ''
    rewards.value = []
    voiceSeed.value += 1
  }, ms)
}

function startVisit(): void {
  const host = readIsland(window.location.search, takeChallengerName())
  if (!host) return
  visit.value = host
  const own = currentPet.value
  // Your own link shows your island, but has no gift for you.
  if (own && (own.name !== host.name || own.species !== host.species)) visitGift.value = pet.receiveVisitGift()
  trackEvent('island_visited', { has_pet: Boolean(own), gift: visitGift.value > 0 })
}

function endVisit(): void {
  playSound('tap')
  visit.value = null
  flashLine.value = ''
  window.history.replaceState(window.history.state, '', withoutChallenge(window.location.href))
}

function handleStroke(): void {
  if (!currentPet.value && !visit.value) return
  playSound('pet')
  if (!visit.value) pet.recordPat()
  const lines = messages.value.voice.petted
  say(lines[strokeCount % lines.length] ?? '', 2200)
  if (strokeCount === 0) trackEvent('pet_patted', {})
  strokeCount += 1
}

watch(
  () => Boolean(challenge.value && !visit.value && currentPet.value && isWorldLive.value),
  (isReady) => {
    if (isReady) openGame()
  },
)

function openGame(): void {
  playSound('tap')
  sheet.value = null
  tryOn.value = undefined
  tryDecor.value = null
  // It may have been last week when the page was opened.
  gameRecord.value = normalizeGameRecord(gameRecord.value)
  if (wantsGame.value) trackEvent('welcome_step', { done: 'game' })
  wantsGame.value = false
  isPlaying.value = true
}

function closeGame(): void {
  isPlaying.value = false
  isRoundRunning.value = false
  if (challenge.value) {
    challenge.value = null
    window.history.replaceState(window.history.state, '', withoutChallenge(window.location.href))
  }
  if (afterGame) showCelebration(afterGame)
  afterGame = null
}

function openCamera(): void {
  playSound('tap')
  sheet.value = null
  tryOn.value = undefined
  tryDecor.value = null
  photoView.value = 'near'
}

function closeCamera(): void {
  photoView.value = null
  growing.value = 'album'
  sheet.value = 'grow'
}

function settleRound(game: GameId, score: number, seed: number): RoundOutcome {
  const result = recordRound(gameRecord.value, game, score, Date.now(), seed)
  gameRecord.value = result.record
  try {
    localStorage.setItem(GAME_RECORD_KEY, JSON.stringify(result.record))
  } catch {
    // The record then lasts for this visit only.
  }
  const { isBest, exp, affinityExp, coins, week } = result
  pet.finishMiniGame(score, { exp, affinityExp, coins: coins + (week?.coins ?? 0) })

  return { best: bestOf(result.record, game), isBest, exp, affinityExp, coins, week }
}

function openSheet(id: SheetId | null): void {
  if (id === 'grow' && canMeetFirst.value) growing.value = 'friends'
  playSound('tap')
  sheet.value = sheet.value === id ? null : id
  tryOn.value = undefined
  tryDecor.value = null
}

function isMine(outfit: PetOutfitId): boolean {
  return canWear(outfit, currentPet.value?.season.outfits ?? [], shop.owns('outfit-pack'))
}

function handleWear(outfit: PetOutfitId | null): void {
  if (!outfit || isMine(outfit)) {
    tryOn.value = undefined
    pet.updatePetSettings({ outfit })
    trackEvent('outfit_changed', { outfit: outfit ?? 'none' })
    return
  }
  tryOn.value = outfit
  if (outfit) trackEvent('outfit_tried', { outfit })
}

function handleReset(): void {
  openSheet(null)
  void useIslandPhotos().removeAll()
  pet.resetPet()
}

function measure(): void {
  viewport.value = { width: window.innerWidth, height: window.innerHeight }
}

function handleSettingsUpdate(settings: Partial<PetSettings>): void {
  const previous = effectiveSettings.value
  pet.updatePetSettings(settings)
  if (settings.titleMode && settings.titleMode !== previous.titleMode) {
    trackEvent('title_mode_changed', { mode: settings.titleMode })
  }
  if (typeof settings.careNotifications === 'boolean' && settings.careNotifications !== previous.careNotifications) {
    trackEvent('notifications_toggled', { enabled: settings.careNotifications })
  }
}

function getNotificationContent(status: PetStatus): CareNotificationContent {
  const settings = effectiveSettings.value
  if (settings.titleMode === 'disguise') {
    return {
      title: getDisguiseTitleValue(settings.disguiseTitleId, locale.value, settings.customDisguiseTitle),
      body: messages.value.notifications.disguisedBody,
    }
  }

  return {
    title: currentPet.value?.name ?? messages.value.app.name,
    body: messages.value.status.messages[status],
  }
}

function handleImportBackup(code: string): boolean {
  const purchases = pet.importPetBackup(code)
  const ok = purchases !== null
  if (purchases?.length) shop.addEntitlements(purchases)
  trackEvent('backup_imported', { ok })

  return ok
}

function handleVisibilityChange(): void {
  isDocumentVisible.value = document.visibilityState === 'visible'
  if (isDocumentVisible.value) pet.applyLiveDecay()
}

function handleColorSchemeChange(event: MediaQueryListEvent): void {
  prefersDark.value = event.matches
}
</script>

<template>
  <div class="game" :data-theme="currentPet || visit ? resolvedThemeId : 'light'" :data-sheet="sheet ?? undefined">
    <LazySpeedCheck v-if="isSpeedChecking" />
    <template v-else-if="pet.isReady.value">
      <GameCanvas
        ref="world"
        :mode="currentPet || visit ? 'home' : 'adopt'"
        :species="stageSpecies"
        :status="stageStatus"
        :action="visit ? null : pet.activeReaction.value"
        :outfit="stageOutfit"
        :name="visit ? visit.name : currentPet?.name"
        :unlocks="unlockIds"
        :decor="shownDecor"
        :mates="restingMates"
        :overview="isDecorating || Boolean(visit) || photoView === 'island'"
        :night="Boolean(currentPet || visit) && resolvedThemeId === 'dark'"
        :insets="insets"
        :label="canvasLabel"
        @pet="handleStroke"
        @mate="playSound('pet')"
        @live="isWorldLive = isSettled = true"
        @unsupported="pet.skipGameGoal(); isSettled = true"
      >
        <template v-if="visit || (currentPet && !isHudHidden && !isDecorating && (isWide || !sheet))">
          <ul v-if="rewards.length" class="pops" role="status">
            <li v-for="reward in rewards" :key="reward">{{ reward }}</li>
          </ul>
          <p class="bubble" aria-live="polite">{{ speech }}</p>
          <span v-if="!visit && pet.welcomeStep.value === 'pat'" class="touch-here" aria-hidden="true" />
        </template>
      </GameCanvas>

      <main v-if="visit" class="hud">
        <VisitCard :host="visit" :own="ownIsland" :gift="visitGift" @leave="endVisit" />
      </main>
      <main v-else-if="!currentPet">
        <AdoptScreen
          :species="browsing"
          :title-mode="effectiveSettings.titleMode"
          :asks-title-mode="!isTouch"
          :invited-species="invitedSpecies"
          :unreadable="pet.unreadableSave.value"
          :dare="challenge ? messages.minigame.dareAdopt.replace('{name}', challenge.name || messages.minigame.someone).replace('{score}', String(challenge.score)) : undefined"
          :import-backup="handleImportBackup"
          @browse="browsing = $event"
          @select="handleSpeciesSelect"
          @update-settings="handleSettingsUpdate"
        />
        <LocaleSwitcher class="adopt-locale" :selected-locale="locale" :label="messages.locale.label" @select="setLocale" />
      </main>

      <main v-else class="hud">
        <header v-show="!isPlaying && !photoView" class="plate">
          <button class="plate__face" type="button" :aria-label="messages.voice.petLabel.replace('{name}', currentPet.name)" @click="world?.stroke()">
            <img :src="petFace ?? facePath(currentPet.species, effectiveStatus, ownedOutfit)" alt="">
          </button>
          <div class="plate__text">
            <h1>{{ currentPet.name }}</h1>
            <p>{{ messages.status.labels[effectiveStatus] }}</p>
            <div class="plate__level">
              <strong>Lv.{{ currentPet.growth.level }}</strong>
              <span aria-hidden="true"><i :style="{ width: `${pet.levelProgress.value?.percent ?? 0}%` }" /></span>
            </div>
          </div>
        </header>
        <button v-show="!isHudHidden" class="purse" type="button" :aria-label="messages.island.purse.replace('{coins}', String(currentPet.island.coins))" @click="openIslandShop">
          <img src="/ui/coin.webp" alt=""><span aria-hidden="true">{{ currentPet.island.coins }}</span>
        </button>

        <nav v-show="!isHudHidden" class="rail" :aria-label="messages.game.menu">
          <button v-if="isWorldLive" class="rail__item rail__item--game" :class="{ 'rail__item--alert': isWeekNew, 'rail__item--first': isAskingToPlay }" type="button" @click="openGame">
            <img src="/ui/star.webp" alt="">
            <span>{{ messages.minigame.menu }}</span>
          </button>
          <button
            v-for="item in menu"
            :key="item.id"
            class="rail__item"
            :class="{ 'rail__item--alert': item.alert }"
            type="button"
            :aria-expanded="sheet === item.id"
            @click="openSheet(item.id)"
          >
            <img :src="`/ui/${item.icon}.webp`" alt="">
            <span>{{ item.label }}</span>
          </button>
          <button v-if="pet.streakInfo.value?.current" class="rail__item rail__item--streak" type="button" :aria-label="messages.streak.days.replace('{days}', String(pet.streakInfo.value.current))" @click="openSheet('goal')">
            <img :class="{ 'week__off': !pet.streakInfo.value.caredToday }" src="/ui/flame.webp" alt="">
            <span aria-hidden="true">{{ pet.streakInfo.value.current }}</span>
          </button>
        </nav>

        <div v-if="!sheet && !isHudHidden" ref="notices" class="notices">
          <WelcomeGift v-if="pet.welcomeStep.value === 'gift'" @open="openGift" />
          <PromiseNotice
            v-else-if="pet.promisedGift.value && (pet.promisedGift.value.isReady || !pet.promisedGift.value.told)"
            :gift="pet.promisedGift.value.gift"
            :is-ready="pet.promisedGift.value.isReady"
            @open="openPromise"
            @dismiss="pet.hearPromise()"
          />
          <section v-else-if="pet.returnReport.value" class="notice return-report" aria-live="polite">
            <p>{{ messages.returnReport.elapsed[pet.returnReport.value.bucket] }}</p>
            <strong>{{ messages.returnReport.status[pet.returnReport.value.status].replace('{name}', currentPet.name) }}</strong>
          </section>
          <SeasonNotice
            v-else-if="!pet.welcomeStep.value && !isAskingToPlay && pet.activeSeason.value && seenSeason !== pet.activeSeason.value.key && (currentPet.growth.exp > 0 || currentPet.growth.level > 1)"
            :event="pet.activeSeason.value"
            @open="openSeason"
            @dismiss="hideSeasonNotice"
          />
          <PinTip
            v-else-if="!pet.welcomeStep.value && !isAskingToPlay && (currentPet.growth.exp > 0 || currentPet.growth.level > 1)"
            :notifies="effectiveSettings.careNotifications === true"
            @update-settings="handleSettingsUpdate"
            @how-to-install="openSheet('settings')"
          />
        </div>

        <CareDock
          v-show="!isHudHidden && (isWide || !sheet)"
          :stats="currentPet.stats"
          :last-played-at="currentPet.lastPlayedAt"
          :cooldowns="pet.actionCooldowns.value"
          :active-action="pet.activeReaction.value"
          :limit="pet.actionLimitInfo.value"
          :recommended="recommendedAction"
          :is-first="pet.welcomeStep.value === 'care'"
          @action="handleAction"
          :can-play-game="isWorldLive"
          @recharge="handleRecharge"
          @game="openGame"
        />

        <Transition name="sheet">
          <GameSheet v-if="activeMenu" :key="activeMenu.id" :title="activeMenu.label" :icon="activeMenu.icon" @close="openSheet(null)">
            <GoalSheet
              v-if="sheet === 'goal' && pet.dailyGoal.value"
              :goal="pet.dailyGoal.value"
              :feedback="pet.dailyGoalRewardFeedback.value"
              :promise="pet.promisedGift.value"
              :streak="pet.streakInfo.value"
              :event="pet.activeSeason.value"
              :season="currentPet.season"
              :species="currentPet.species"
              @claim="handleClaimDailyGoal"
            />
            <template v-else-if="sheet === 'grow'">
              <div class="tabs" role="group" :aria-label="messages.game.grow">
                <button type="button" :aria-pressed="growing === 'grow'" @click="growing = 'grow'">{{ messages.game.grow }}</button>
                <button type="button" :aria-pressed="growing === 'friends'" @click="growing = 'friends'">{{ messages.friends.title }}</button>
                <button type="button" :aria-pressed="growing === 'album'" @click="growing = 'album'">{{ messages.album.title }}</button>
              </div>
              <MemoryAlbum
                v-if="growing === 'album' && ownIsland"
                :island="ownIsland"
                :can-photograph="isWorldLive"
                @camera="openCamera"
                :memories="(currentPet as PetState).memories ?? []"
                :species="currentPet.species"
                :level="currentPet.growth.level"
                :names="namesHere"
              />
              <FriendBook
                v-else-if="growing === 'friends'"
                :species="currentPet.species"
                :name="currentPet.name"
                :level="currentPet.growth.level"
                :friends="(currentPet as PetState).friends ?? []"
                :price="getFriendPrice(currentPet as PetState)"
                :coins="currentPet.island.coins"
                :outfit="ownedOutfit"
                :household="household"
                @call="handleCall"
                @invite="handleInvite"
              />
              <GrowSheet
                v-else-if="pet.levelProgress.value && pet.affinityProgress.value"
                :island-level="getIslandLevel(currentPet as PetState)"
                :species="currentPet.species"
                :name="currentPet.name"
                :level="currentPet.growth.level"
                :level-progress="pet.levelProgress.value"
                :affinity-progress="pet.affinityProgress.value"
                :personality="currentPet.personality"
                :streak-days="pet.streakInfo.value?.current ?? 0"
                :outfit="ownedOutfit"
              />
            </template>
            <template v-else-if="sheet === 'closet'">
              <div class="tabs" role="group" :aria-label="messages.game.closet">
                <button type="button" :aria-pressed="dressing === 'island'" @click="dressing = 'island'">{{ messages.island.tabIsland }}</button>
                <button type="button" :aria-pressed="dressing === 'outfit'" @click="dressing = 'outfit', tryDecor = null">{{ messages.island.tabOutfit }}</button>
              </div>
              <IslandShareButton v-if="dressing === 'island' && ownIsland" :island="ownIsland" :label="messages.visit.share" source="closet" />
              <button v-if="dressing === 'island' && isWorldLive" class="button" type="button" @click="openCamera">{{ messages.photo.open }}</button>
              <DecorShop v-if="dressing === 'island'" :island="currentPet.island" :trying="tryDecor" :event="pet.activeSeason.value?.id ?? null" @try="tryDecor = $event" @buy="handleBuyDecor" @toggle="handleToggleDecor" />
              <ClosetSheet v-else :species="currentPet.species" :wearing="shownOutfit" :earned="currentPet.season.outfits" :offered="pet.activeSeason.value?.outfit ?? null" @wear="handleWear" />
            </template>
            <SettingsSheet
              v-else-if="sheet === 'settings'"
              :name="currentPet.name"
              :settings="effectiveSettings"
              :backup-code="backupCode"
              :import-backup="handleImportBackup"
              @update-name="pet.updatePetName"
              @update-settings="handleSettingsUpdate"
              @reset="handleReset"
            />
          </GameSheet>
        </Transition>

        <MiniGame
          v-if="isPlaying && world"
          :world="world"
          :species="currentPet.species"
          :name="currentPet.name"
          :level="currentPet.growth.level"
          :streak-days="pet.streakInfo.value?.current ?? 0"
          :outfit="ownedOutfit"
          :bests="{ snack: gameRecord.best, rope: gameRecord.ropeBest, song: gameRecord.songBest }"
          :last="gameRecord.last"
          :week-best="gameRecord.week.best"
          :challenge="challenge"
          :settle="settleRound"
          @running="isRoundRunning = $event"
          @close="closeGame"
        />

        <PhotoMode
          v-if="photoView && world && ownIsland"
          :frame="viewfinder"
          :view="photoView"
          :island="ownIsland"
          :take-photo="world.takePhoto"
          @view="photoView = $event"
          @cheer="world.cheer()"
          @close="closeCamera"
        />

        <CelebrationCard
          v-if="celebration"
          :celebration="celebration"
          :species="currentPet.species"
          :name="currentPet.name"
          :level="currentPet.growth.level"
          :streak-days="pet.streakInfo.value?.current ?? 0"
          :outfit="ownedOutfit"
          :household="household ?? undefined"
          :memories="(currentPet as PetState).memories"
          @close="closeCelebration"
        />
      </main>
    </template>
    <p v-else class="loading">{{ messages.app.restoring }}</p>

    <div v-if="purchaseNoticeText" class="toast" :class="`toast--${purchases.notice.value?.kind}`" role="status">
      <span>{{ purchaseNoticeText }}</span>
      <button class="button button--small" type="button" @click="purchases.dismissNotice">{{ messages.shop.dismiss }}</button>
    </div>
    <p v-else-if="pet.storageError.value" class="toast" role="status">{{ messages.app.storageWarning }}</p>
  </div>
</template>
