import { listenForInstall } from '~/composables/useInstall'

// Home-screen install, offline visits and notifications all hang on the service worker.
export default defineNuxtPlugin(() => {
  listenForInstall()
  if (import.meta.dev || !('serviceWorker' in navigator)) return

  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Private windows may refuse it; the game itself does not need it.
    })
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
})
