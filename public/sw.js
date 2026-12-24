// Tab Pet's service worker: opens the game without a network, and shows "come see me" pushes.
// Pets live in the browser, so an offline visit is a whole visit.
const PAGES = 'tab-pet-pages-1'
const FILES = 'tab-pet-files-1'
// What to say when a push arrives, written by the game itself on leaving (composables/usePush.ts).
const NOTE = 'tab-pet-note'
const MOST_FILES = 90

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('tab-pet-') && ![PAGES, FILES, NOTE].includes(name)) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  // Links from friends open the same page, so a first visit through one counts too.
  if (request.mode === 'navigate' && /^\/(?:(?:invite|dare|island)\/[a-z]+\/?)?$/.test(url.pathname)) event.respondWith(openPage(request))
  // These never change under the same name.
  else if (url.pathname.startsWith('/_nuxt/')) event.respondWith(fromCacheFirst(event))
  else if (/^\/(ui|pets)\//.test(url.pathname)) event.respondWith(fromCacheThenFresh(event))
})

// Always the newest page when there is a network.
async function openPage(request) {
  const cache = await caches.open(PAGES)
  try {
    const response = await fetch(request)
    if (response.ok) await cache.put('/', response.clone())

    return response
  } catch (error) {
    const kept = await cache.match('/')
    if (kept) return kept
    throw error
  }
}

async function fromCacheFirst(event) {
  const cache = await caches.open(FILES)
  const kept = await cache.match(event.request)
  if (kept) return kept

  return keep(cache, event)
}

async function fromCacheThenFresh(event) {
  const cache = await caches.open(FILES)
  const kept = await cache.match(event.request)
  const fresh = keep(cache, event)
  if (!kept) return fresh
  event.waitUntil(fresh.catch(() => {}))

  return kept
}

async function keep(cache, event) {
  const response = await fetch(event.request)
  if (response.ok) {
    const copy = response.clone()
    event.waitUntil((async () => {
      await cache.put(event.request, copy)
      // Files of old versions are the ones that came first.
      const files = await cache.keys()
      for (const old of files.slice(0, Math.max(0, files.length - MOST_FILES))) await cache.delete(old)
    })().catch(() => {}))
  }

  return response
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' })
    // Already here. (Safari drops a site whose pushes show nothing, so there it always shows.)
    const mine = await self.registration.pushManager.getSubscription()
    if (windows.some((client) => client.visibilityState === 'visible') && !mine?.endpoint.includes('.push.apple.com')) return

    const kept = await caches.open(NOTE).then((cache) => cache.match('/note')).catch(() => undefined)
    const note = kept ? await kept.json() : { title: 'Tab Pet', body: '' }
    await self.registration.showNotification(note.title, {
      body: note.body,
      icon: note.icon,
      badge: '/app/badge-96.png',
      tag: 'tab-pet-care',
    })
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (windows[0]) return windows[0].focus()

    return self.clients.openWindow('/?utm_source=push')
  })())
})
