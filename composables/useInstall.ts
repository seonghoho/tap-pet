import { computed, readonly, ref } from 'vue'
import { getInstallKind, isAppleTouch } from '~/utils/installKind'

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }> }

const heldPrompt = ref<InstallPrompt | null>(null)
const isInstalled = ref(false)
const device = ref({ userAgent: '', maxTouchPoints: 0 })
const kind = computed(() => getInstallKind({ ...device.value, isInstalled: isInstalled.value, hasPrompt: heldPrompt.value !== null }))
const isApple = computed(() => isAppleTouch(device.value.userAgent, device.value.maxTouchPoints))

// The browser offers installing early and once, so this runs from a plugin before the app does.
export function listenForInstall(): void {
  device.value = { userAgent: navigator.userAgent, maxTouchPoints: navigator.maxTouchPoints }
  isInstalled.value = window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    heldPrompt.value = event as InstallPrompt
  })
  window.addEventListener('appinstalled', () => {
    heldPrompt.value = null
    trackEvent('app_installed', {})
  })
}

export function useInstall() {
  async function install(): Promise<void> {
    const prompt = heldPrompt.value
    if (!prompt) return
    // A prompt works once; the browser sends another if it was turned down.
    heldPrompt.value = null
    const { outcome } = await prompt.prompt()
    trackEvent('install_prompted', { result: outcome })
  }

  return { kind, isApple, isInstalled: readonly(isInstalled), install }
}
