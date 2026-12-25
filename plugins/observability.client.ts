import { takeChallengerName } from '~/utils/shareLink'
import { isAnalyticsOptedOut, ANALYTICS_CONSENT_EVENT } from '~/composables/useAnalyticsConsent'

// Product analytics (PostHog) and error reporting (Sentry). Both stay off unless their
// public keys are configured, so local development and forks send nothing. They are heavier
// than the rest of the interface, so they load after the pet is on screen; whatever
// happens before that is kept and sent once they are ready.
export default defineNuxtPlugin((nuxtApp) => {
  takeChallengerName()
  const config = useRuntimeConfig().public
  const environment = String(config.appEnv || 'development')

  if (config.sentryDsn) reportErrors(nuxtApp, String(config.sentryDsn), environment)
  if (config.posthogKey) measureUse(String(config.posthogKey), String(config.posthogHost), environment)
})

function reportErrors(nuxtApp: Pick<ReturnType<typeof useNuxtApp>, 'hook' | 'vueApp'>, dsn: string, environment: string): void {
  const early: unknown[] = []
  let load: Promise<void> | null = null
  const start = () => load ??= import('@sentry/vue').then(({ captureException, init }) => {
    window.removeEventListener('error', onError)
    window.removeEventListener('unhandledrejection', onRejection)
    stopVue()
    init({
      app: nuxtApp.vueApp,
      dsn,
      environment,
      tracesSampleRate: 0,
      // Pet names and backup codes never leave the browser.
      beforeBreadcrumb: (breadcrumb) => (breadcrumb.category === 'ui.input' ? null : breadcrumb),
    })
    for (const error of early) captureException(error)
  }, () => {
    // Blocked or offline: the game goes on without it.
  })
  // An error is worth loading the reporter for right away.
  const keep = (error: unknown) => {
    if (early.length < 10) early.push(error)
    void start()
  }
  const onError = (event: ErrorEvent) => { if (event.error) keep(event.error) }
  const onRejection = (event: PromiseRejectionEvent) => keep(event.reason)
  window.addEventListener('error', onError)
  window.addEventListener('unhandledrejection', onRejection)
  const stopVue = nuxtApp.hook('vue:error', keep)
  whenQuiet(() => void start())
}

function measureUse(key: string, host: string, environment: string): void {
  type Capture = (name: string, properties: Record<string, unknown>, options?: { timestamp: Date }) => void
  const early: { name: string, properties: Record<string, unknown>, timestamp: Date }[] = [
    // Counted from now, not from when the library arrives: on a slow phone that can be after
    // the first tap, and the first step would then seem to come second.
    { name: '$pageview', properties: {}, timestamp: new Date() },
  ]
  let capture: Capture | null = null

  window.addEventListener('tabpet:analytics', (event) => {
    const { event: name, ...properties } = (event as CustomEvent<Record<string, unknown>>).detail

    if (capture) capture(String(name), properties)
    else if (early.length < 50) early.push({ name: String(name), properties, timestamp: new Date() })
  })

  whenQuiet(async () => {
    try {
      const { default: posthog } = await import('posthog-js')
      posthog.init(key, {
        api_host: host,
        persistence: 'localStorage',
        person_profiles: 'identified_only',
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: true,
        disable_session_recording: true,
        opt_out_capturing_by_default: isAnalyticsOptedOut(),
      })
      posthog.register({ app_env: environment })
      window.addEventListener(ANALYTICS_CONSENT_EVENT, (event) => {
        if ((event as CustomEvent<{ optedOut: boolean }>).detail.optedOut) posthog.opt_out_capturing()
        else posthog.opt_in_capturing()
      })
      capture = (name, properties, options) => void posthog.capture(name, properties, options)
      // Someone who opted out in the meantime is not measured after all.
      if (!isAnalyticsOptedOut()) for (const { name, properties, timestamp } of early) capture(name, properties, { timestamp })
      early.length = 0
    } catch {
      // Blocked or offline: the game goes on without it.
    }
  })
}

// After the page has loaded and the 3D scene had its turn, but never much later.
function whenQuiet(run: () => void): void {
  const soon = () => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 2000 })
    else setTimeout(run, 1000)
  }
  if (document.readyState === 'complete') soon()
  else window.addEventListener('load', soon, { once: true })
}
