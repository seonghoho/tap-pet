import { isAnalyticsOptedOut } from '~/composables/useAnalyticsConsent'
import type { ShopProductId } from '~/constants/shop'
import type { Quality } from '~/game/pet'
import type { GameId } from '~/game/round'
import type { DecorId, PetAction, PetOutfitId, PetReturnReportBucket, PetSpecies, PetStatus, SeasonEventId, TitleMode } from '~/types/pet'
import type { PaceMoment } from '~/utils/speedCheck'

// Every product event in one typed map, so dashboards and code agree on names.
// See docs/06-analytics-events.md for what each one is for.
export type AnalyticsEvents = {
  pet_created: {
    species: PetSpecies
    title_mode: TitleMode
    custom_name: boolean
    source: 'invite' | 'direct'
    invited_same_species: boolean
  }
  invite_landed: { species: PetSpecies, has_pet: boolean }
  care_performed: { action: PetAction, recommended: boolean, level: number }
  care_limit_reached: { level: number }
  care_recharge_used: Record<string, never>
  daily_goal_claimed: { streak: number, goal: string, all: boolean }
  friend_invited: { species: PetSpecies, friends: number, coins_left: number }
  photo_taken: { view: 'near' | 'island', result: 'kept' | 'full' | 'failed' }
  // How it left, never what it says.
  feedback_sent: { way: 'mail' | 'link' | 'copy' }
  photo_shared: { result: 'shared' | 'downloaded', source: 'camera' | 'album' }
  album_opened: { memories: number }
  friend_called: { species: PetSpecies, friends: number }
  decor_bought: { item: string, coins_left: number }
  welcome_step: { done: 'pat' | 'care' | 'gift' | 'game' }
  tomorrow_gift_opened: { streak: number }
  season_stamp: { season: SeasonEventId | 'none', stamps: number }
  streak_gift: { days: number, gift: DecorId | 'coins' }
  streak_extended: { days: number }
  return_visit: { bucket: PetReturnReportBucket, status: PetStatus }
  title_mode_changed: { mode: TitleMode }
  notifications_toggled: { enabled: boolean }
  notification_shown: { status: PetStatus }
  share_card_created: { result: 'shared' | 'downloaded', format: 'video' | 'photo', source: 'panel' | 'celebration' | 'challenge' | 'friends' }
  celebration_shown: { kind: 'level' | 'streak' | 'season' | 'friend', value: number }
  backup_exported: Record<string, never>
  backup_imported: { ok: boolean }
  pin_tip_dismissed: { tip: 'install' | 'notify' | 'send' | 'pin' }
  install_prompted: { result: 'accepted' | 'dismissed' }
  app_installed: Record<string, never>
  app_opened: { from: 'homescreen' | 'push' }
  send_to_desktop: { result: 'shared' | 'copied' }
  pet_patted: Record<string, never>
  shop_viewed: { source: 'closet' }
  checkout_started: { product: ShopProductId }
  purchase_completed: { product: ShopProductId, amount: number }
  purchase_failed: { code: string }
  purchase_restored: { ok: boolean }
  game_started: { game: GameId, source: 'home' | 'weekly' | 'challenge' | 'again' }
  game_finished: { game: GameId, score: number, best: boolean, rival: 'none' | 'won' | 'lost' | 'draw', weekly_stars: number | null }
  challenge_landed: { has_pet: boolean }
  island_shared: { result: 'shared' | 'copied', source: 'closet' | 'visit' }
  island_visited: { has_pet: boolean, gift: boolean }
  sound_toggled: { enabled: boolean }
  outfit_tried: { outfit: PetOutfitId }
  speed_measured: {
    moment: PaceMoment
    fps: number
    slow_ms: number
    device: 'phone' | 'computer'
    quality: Quality
    lighter: number
    mates: number
  }
  outfit_changed: { outfit: PetOutfitId | 'none' }
}

export type AnalyticsEventName = keyof AnalyticsEvents

type AnalyticsWindow = Window & { dataLayer?: unknown[] }

// No vendor is wired in: events go to a GTM-style dataLayer when one exists and are
// always re-emitted as a DOM event, so any analytics SDK can subscribe later.
export function trackEvent<Name extends AnalyticsEventName>(name: Name, properties: AnalyticsEvents[Name]): void {
  if (!import.meta.client || typeof window === 'undefined') return
  if (isAnalyticsOptedOut()) return

  // The name goes last: no property may ever take its place.
  const payload = { ...properties, event: `tab_pet_${name}` }
  const analyticsWindow = window as AnalyticsWindow

  analyticsWindow.dataLayer?.push(payload)
  window.dispatchEvent(new CustomEvent('tabpet:analytics', { detail: payload }))

  if (import.meta.dev) {
    console.debug('[analytics]', payload)
  }
}
