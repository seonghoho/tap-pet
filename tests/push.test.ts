import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { createPushStore, isSameSecret, readDueAt, readEndpoint, sendDuePushes, signVapid, type PushFetch, type PushStore } from '~/server/utils/push'
import { getInstallKind } from '~/utils/installKind'
import { planNudge } from '~/utils/petNudge'

const HOUR = 3_600_000
const NOW = new Date(2026, 5, 10, 12).getTime()
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const jwk = privateKey.export({ format: 'jwk' })
const KEYS = {
  publicKey: Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64url'),
  privateKey: jwk.d!,
  contact: 'mailto:hello@example.com',
}
const FCM = 'https://fcm.googleapis.com/fcm/send/'

function memoryStore(entries: Record<string, number>): PushStore & { list: Map<string, number> } {
  const list = new Map(Object.entries(entries))

  return {
    list,
    schedule: async (endpoint, dueAt) => { list.set(endpoint, dueAt) },
    cancel: async (endpoint) => list.delete(endpoint),
    due: async (now, limit) => [...list].filter(([, dueAt]) => dueAt <= now).slice(0, limit).map(([endpoint, dueAt]) => ({ endpoint, dueAt })),
  }
}

const answering = (status: (url: string) => number) =>
  vi.fn<PushFetch>(async (url) => ({ ok: status(url) < 400, status: status(url), json: async () => ({}) }))

describe('push addresses and times', () => {
  it('accepts only real push services', () => {
    for (const url of [`${FCM}abc`, 'https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc', 'https://wns2-par02p.notify.windows.com/w/?token=abc']) {
      expect(readEndpoint(url)).toBe(url)
    }
    for (const url of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.test/x', 'https://evil.test/fcm.googleapis.com', 'https://user@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8080/x', 'http://169.254.169.254/', '', null, 3]) {
      expect(readEndpoint(url), String(url)).toBeNull()
    }
  })

  it('keeps times within reason', () => {
    expect(readDueAt(NOW - HOUR, NOW)).toBe(NOW + HOUR)
    expect(readDueAt(NOW + 5 * HOUR, NOW)).toBe(NOW + 5 * HOUR)
    expect(readDueAt(Number.MAX_VALUE, NOW)).toBe(NOW + 30 * 24 * HOUR)
    expect(readDueAt('soon', NOW)).toBeNull()
    expect(readDueAt(Number.NaN, NOW)).toBeNull()
  })

  it('refuses everything while no secret is set', () => {
    expect(isSameSecret('', '')).toBe(false)
    expect(isSameSecret('wrong', 'right')).toBe(false)
    expect(isSameSecret('right', 'right')).toBe(true)
  })
})

describe('sending', () => {
  it('signs a token the push service can check', () => {
    const [, token, key] = /^vapid t=(.+), k=(.+)$/.exec(signVapid(`${FCM}abc`, KEYS, NOW))!
    const [head, body, signature] = token!.split('.')
    const claims = JSON.parse(Buffer.from(body!, 'base64url').toString())

    expect(key).toBe(KEYS.publicKey)
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: NOW / 1000 + 12 * 3600, sub: KEYS.contact })
    expect(verify('sha256', Buffer.from(`${head}.${body}`), { key: createPublicKey(publicKey.export({ type: 'spki', format: 'pem' })), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature!, 'base64url'))).toBe(true)
  })

  it('sends what is due once, forgets dead addresses and retries the rest later', async () => {
    const store = memoryStore({
      [`${FCM}fine`]: NOW - HOUR,
      [`${FCM}gone`]: NOW - HOUR,
      [`${FCM}busy`]: NOW - HOUR,
      [`${FCM}stale`]: NOW - 48 * HOUR,
      [`${FCM}later`]: NOW + HOUR,
    })
    const fetcher = answering((url) => (url.endsWith('gone') ? 410 : url.endsWith('busy') || url.endsWith('stale') ? 503 : 201))
    const report = await sendDuePushes({ store, keys: KEYS, fetcher, clock: () => NOW })

    expect(report).toEqual({ sent: 1, gone: 1, failed: 2, isFinished: true })
    expect(fetcher).toHaveBeenCalledTimes(4)
    expect(fetcher.mock.calls.every(([, init]) => init.body === undefined)).toBe(true)
    expect([...store.list]).toEqual([[`${FCM}later`, NOW + HOUR], [`${FCM}busy`, NOW - HOUR]])
  })

  it('works through more than one batch', async () => {
    const store = memoryStore(Object.fromEntries(Array.from({ length: 450 }, (_, i) => [`${FCM}${i}`, NOW - 1])))
    const report = await sendDuePushes({ store, keys: KEYS, fetcher: answering(() => 201), clock: () => NOW })

    expect(report).toMatchObject({ sent: 450, isFinished: true })
    expect(store.list.size).toBe(0)
  })

  it('speaks to Redis in one sorted set', async () => {
    const fetcher = vi.fn<PushFetch>(async () => ({ ok: true, status: 200, json: async () => ({ result: [`${FCM}a`, '5', `${FCM}b`, '6'] }) }))
    const store = createPushStore('https://redis.test', 'token', fetcher)

    expect(await store.due(10, 2)).toEqual([{ endpoint: `${FCM}a`, dueAt: 5 }, { endpoint: `${FCM}b`, dueAt: 6 }])
    await store.schedule(`${FCM}a`, 7)
    expect(fetcher.mock.calls.map(([, init]) => JSON.parse(init.body!))).toEqual([
      ['ZRANGEBYSCORE', 'tab-pet:push:due', 0, 10, 'WITHSCORES', 'LIMIT', 0, 2],
      ['ZADD', 'tab-pet:push:due', 7, `${FCM}a`],
    ])
  })
})

describe('when the friend calls', () => {
  const pet = (fullness: number, energy = 100, cleanliness = 100, now = NOW) => ({ stats: { fullness, energy, cleanliness }, lastUpdatedAt: now })

  it('leaves people alone for a while, then calls for the first real need', () => {
    expect(planNudge(pet(5), NOW)).toEqual({ at: NOW + 3 * HOUR, status: 'hungry' })
    const later = planNudge(pet(60), NOW)
    expect(later.status).toBe('hungry')
    expect(later.at).toBeGreaterThan(NOW + 3 * HOUR)
    expect(planNudge(pet(100, 40), NOW).status).toBe('sleepy')
  })

  it('never calls at night', () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const now = new Date(2026, 5, 10, hour, 40).getTime()
      for (const fullness of [5, 45, 70, 100]) {
        const { at } = planNudge(pet(fullness, 100, 100, now), now)
        expect(at).toBeGreaterThanOrEqual(now + 3 * HOUR)
        expect(at).toBeLessThanOrEqual(now + 48 * HOUR)
        expect(new Date(at).getHours()).toBeGreaterThanOrEqual(9)
        expect(new Date(at).getHours()).toBeLessThan(22)
      }
    }
  })
})

describe('installing', () => {
  const base = { maxTouchPoints: 5, isInstalled: false, hasPrompt: false }
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'

  it('offers what each browser can really do', () => {
    expect(getInstallKind({ ...base, userAgent: 'Android Chrome', hasPrompt: true })).toBe('prompt')
    expect(getInstallKind({ ...base, userAgent: 'Android Chrome Safari/537.36' })).toBe('none')
    expect(getInstallKind({ ...base, userAgent: IPHONE })).toBe('by-hand')
    expect(getInstallKind({ ...base, userAgent: MAC })).toBe('by-hand')
    expect(getInstallKind({ ...base, userAgent: MAC, maxTouchPoints: 0 })).toBe('none')
    expect(getInstallKind({ ...base, userAgent: `${IPHONE} KAKAOTALK 10.0` })).toBe('none')
    expect(getInstallKind({ ...base, userAgent: IPHONE, isInstalled: true })).toBe('none')
  })
})
