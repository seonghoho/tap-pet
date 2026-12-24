import type { ComputedRef, Ref } from 'vue'
import { onBeforeUnmount, onMounted, watch } from 'vue'
import type { CareNotificationContent } from '~/composables/useCareNotifications'
import type { PetState, PetStatus } from '~/types/pet'
import { planNudge } from '~/utils/petNudge'

type Source<T> = Ref<T> | ComputedRef<T>

const LAST_PLAN_KEY = 'tab-pet:push-plan'
// Leaving again a minute later does not change the plan enough to tell the server.
const SAME_PLAN_MS = 3_600_000

export function isPushConfigured(): boolean {
  return Boolean(useRuntimeConfig().public.pushKey)
}

// Lets the friend call while the game is closed. On leaving, the server is told only when to
// knock; the words stay on this device, where public/sw.js reads them.
export function usePush(input: {
  isOn: Source<boolean>
  pet: Source<Pick<PetState, 'stats' | 'lastUpdatedAt'> | null>
  // Undefined while disguised as a work tab.
  icon: Source<string | undefined>
  getContent: (status: PetStatus) => CareNotificationContent
}) {
  const key = String(useRuntimeConfig().public.pushKey || '')
  let endpoint = ''

  watch(input.isOn, async (isOn, wasOn) => {
    if (!import.meta.client || !key || !('serviceWorker' in navigator) || !('PushManager' in window)) return
    try {
      if (isOn) await subscribe()
      else if (wasOn) await unsubscribe()
    } catch {
      // Notifications while the tab is open still work.
    }
  }, { immediate: true })

  async function subscribe(): Promise<void> {
    if (Notification.permission !== 'granted') return
    const { pushManager } = await navigator.serviceWorker.ready
    let subscription = await pushManager.getSubscription()
    // Made for another key: it would never ring.
    if (subscription && toBase64Url(subscription.options.applicationServerKey) !== key) {
      await subscription.unsubscribe()
      subscription = null
    }
    subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
    // Turned off again while waiting.
    if (input.isOn.value) endpoint = subscription.endpoint
    else await subscription.unsubscribe()
  }

  async function unsubscribe(): Promise<void> {
    cancel()
    endpoint = ''
    const subscription = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
    await subscription?.unsubscribe()
  }

  function cancel(): void {
    if (!endpoint) return
    tell('cancel', { endpoint })
    remember(0)
  }

  function plan(): void {
    const pet = input.pet.value
    if (!endpoint || !pet || !input.isOn.value) return
    const now = Date.now()
    const nudge = planNudge(pet, now)
    const note = input.getContent(nudge.status)
    void caches.open('tab-pet-note').then((cache) => cache.put('/note', new Response(JSON.stringify({ ...note, icon: input.icon.value })))).catch(() => {})

    if (Math.abs(nudge.at - lastPlan()) < SAME_PLAN_MS) return
    if (tell('schedule', { endpoint, dueAt: nudge.at })) remember(nudge.at)
  }

  function planWhenHidden(): void {
    if (document.visibilityState === 'hidden') plan()
  }

  onMounted(() => {
    if (!key) return
    document.addEventListener('visibilitychange', planWhenHidden)
    window.addEventListener('pagehide', plan)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', planWhenHidden)
    window.removeEventListener('pagehide', plan)
  })

  return { cancel }
}

// A beacon still goes out while the page is closing.
function tell(what: 'schedule' | 'cancel', body: Record<string, unknown>): boolean {
  return navigator.sendBeacon(`/api/push/${what}`, new Blob([JSON.stringify(body)], { type: 'application/json' }))
}

function lastPlan(): number {
  try {
    return Number(localStorage.getItem(LAST_PLAN_KEY)) || 0
  } catch {
    return 0
  }
}

function remember(at: number): void {
  try {
    localStorage.setItem(LAST_PLAN_KEY, String(at))
  } catch {
    // Without storage the server just hears about it more often.
  }
}

function toBase64Url(value: ArrayBuffer | null): string {
  return btoa(String.fromCharCode(...new Uint8Array(value ?? new ArrayBuffer(0)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
