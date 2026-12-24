<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { PetSettings } from '~/types/pet'
import { askToNotify, isNotificationSupported } from '~/composables/useCareNotifications'

// One small tip at a time about keeping the friend close: on the home screen, in a pinned
// tab, or by letting it call.
type Tip = 'install' | 'notify' | 'send' | 'pin'

const DISMISSED_KEYS: Record<Tip, string> = {
  install: 'tab-pet:install-tip-dismissed',
  notify: 'tab-pet:notify-tip-dismissed',
  send: 'tab-pet:pin-tip-dismissed',
  pin: 'tab-pet:pin-tip-dismissed',
}

const props = defineProps<{ notifies: boolean }>()
const emit = defineEmits<{
  updateSettings: [settings: Partial<PetSettings>]
  howToInstall: []
}>()

const { messages } = useLocale()
const { copyText } = useClipboard()
const { kind: installKind, isInstalled, install } = useInstall()
const siteUrl = String(useRuntimeConfig().public.siteUrl || '')
const hasPush = isPushConfigured()
const isReady = ref(false)
const isDone = ref(false)
// Phones have no tab strip, so "pin this tab" means nothing there. Where the game cannot be
// installed either, we help the visitor get the link onto a computer.
const isPhone = ref(false)
const canAsk = ref(false)
const notice = ref('')

const tip = computed<Tip | null>(() => {
  if (!isReady.value || isDone.value) return null
  const order: (Tip | false)[] = [
    isPhone.value && installKind.value !== 'none' && 'install',
    !isInstalled.value && !isPhone.value && 'pin',
    hasPush && canAsk.value && !props.notifies && 'notify',
    !isInstalled.value && isPhone.value && installKind.value === 'none' && 'send',
  ]

  return order.find((item): item is Tip => item !== false && !isDismissed(item)) ?? null
})
const copy = computed(() => ({
  install: messages.value.install,
  notify: messages.value.notifications.tip,
  send: messages.value.pinTip.mobile,
  pin: messages.value.pinTip,
}[tip.value ?? 'pin']))

onMounted(() => {
  isPhone.value = window.matchMedia('(hover: none) and (pointer: coarse)').matches
  canAsk.value = isNotificationSupported() && Notification.permission === 'default'
  isReady.value = true
})

function isDismissed(item: Tip): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEYS[item]) === '1'
  } catch {
    return false
  }
}

function dismiss(): void {
  if (!tip.value) return
  trackEvent('pin_tip_dismissed', { tip: tip.value })
  try {
    localStorage.setItem(DISMISSED_KEYS[tip.value], '1')
  } catch {
    // Blocked storage only means the tip comes back next visit.
  }
  isDone.value = true
}

async function startInstall(): Promise<void> {
  if (installKind.value === 'by-hand') {
    emit('howToInstall')
    return
  }
  await install()
  isDone.value = true
}

async function startNotify(): Promise<void> {
  const answer = await askToNotify()
  if (answer === 'granted') emit('updateSettings', { careNotifications: true })
  dismiss()
}

async function sendToComputer(): Promise<void> {
  const url = new URL('/', siteUrl || window.location.origin)
  url.searchParams.set('utm_source', 'mobile_handoff')
  const link = url.toString()

  if (navigator.share) {
    try {
      await navigator.share({ url: link, title: messages.value.app.name })
      trackEvent('send_to_desktop', { result: 'shared' })
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }

  const copied = await copyText(link)
  notice.value = copied ? messages.value.pinTip.mobile.copied : ''
  if (copied) trackEvent('send_to_desktop', { result: 'copied' })
}
</script>

<template>
  <section v-if="tip" class="notice pin-tip" aria-labelledby="pin-tip-title">
    <strong id="pin-tip-title">{{ copy.title }}</strong>
    <p>{{ notice || copy.body }}</p>
    <div class="notice__actions">
      <button v-if="tip === 'install'" class="button button--main button--small" type="button" @click="startInstall">{{ installKind === 'by-hand' ? messages.install.how : messages.install.action }}</button>
      <button v-else-if="tip === 'notify'" class="button button--main button--small" type="button" @click="startNotify">{{ messages.notifications.tip.action }}</button>
      <button v-else-if="tip === 'send'" class="button button--small" type="button" @click="sendToComputer">{{ messages.pinTip.mobile.send }}</button>
      <button class="button button--small" type="button" @click="dismiss">{{ tip === 'pin' || tip === 'send' ? messages.pinTip.dismiss : messages.install.later }}</button>
    </div>
  </section>
</template>
