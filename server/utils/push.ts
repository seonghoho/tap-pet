import { createPrivateKey, createHash, sign, timingSafeEqual } from 'node:crypto'

// "Come see me" pushes for when the game is closed. The server keeps one list: which browser
// address is due when. No names, no pet, no text; the message is written on the device by
// public/sw.js, so a push carries nothing at all.

const DUE = 'tab-pet:push:due'
const BATCH = 200
const PARALLEL = 40
const HOUR = 3_600_000
const LONGEST_WAIT = 30 * 24 * HOUR
// A push nobody could deliver within a day is stale: the friend will have moved on.
const GIVE_UP_AFTER = 24 * HOUR

// Only real push services: the server must never be talked into calling anything else.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/

export type PushFetch = (url: string, init: { method: string, headers: Record<string, string>, body?: string }) => Promise<{
  ok: boolean
  status: number
  json: () => Promise<unknown>
}>

export type PushStore = {
  schedule: (endpoint: string, dueAt: number) => Promise<void>
  cancel: (endpoint: string) => Promise<boolean>
  due: (now: number, limit: number) => Promise<{ endpoint: string, dueAt: number }[]>
}

// Upstash Redis over HTTPS (what Vercel's Redis storage gives you): one sorted set.
export function createPushStore(url: string, token: string, fetcher: PushFetch): PushStore {
  const run = async (...command: (string | number)[]): Promise<unknown> => {
    const response = await fetcher(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(command),
    })
    if (!response.ok) throw new Error(`Push store answered ${response.status}.`)

    return (await response.json() as { result?: unknown }).result
  }

  return {
    schedule: async (endpoint, dueAt) => { await run('ZADD', DUE, dueAt, endpoint) },
    cancel: async (endpoint) => Number(await run('ZREM', DUE, endpoint)) > 0,
    due: async (now, limit) => {
      const flat = await run('ZRANGEBYSCORE', DUE, 0, now, 'WITHSCORES', 'LIMIT', 0, limit)
      if (!Array.isArray(flat)) return []

      return Array.from({ length: flat.length / 2 }, (_, i) => ({ endpoint: String(flat[i * 2]), dueAt: Number(flat[i * 2 + 1]) }))
    },
  }
}

export function readEndpoint(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 1000) return null
  try {
    const url = new URL(value)

    return url.protocol === 'https:' && !url.port && !url.username && PUSH_HOSTS.test(url.hostname) ? url.href : null
  } catch {
    return null
  }
}

export function readDueAt(value: unknown, now: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null

  return Math.round(Math.min(Math.max(value, now + HOUR), now + LONGEST_WAIT))
}

// Proves to the push service who is sending (VAPID, RFC 8292).
export function signVapid(endpoint: string, keys: { publicKey: string, privateKey: string, contact: string }, now: number): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const body = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: keys.contact,
  })}`
  // The public key is one byte of format, then x and y.
  const point = Buffer.from(keys.publicKey, 'base64url')
  const key = createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: keys.privateKey,
      x: point.subarray(1, 33).toString('base64url'),
      y: point.subarray(33, 65).toString('base64url'),
    },
  })
  const signature = sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')

  return `vapid t=${body}.${signature}, k=${keys.publicKey}`
}

export type SendReport = { sent: number, gone: number, failed: number, isFinished: boolean }

// Sends everything that is due, until the list is empty or time runs out.
export async function sendDuePushes(input: {
  store: PushStore
  keys: { publicKey: string, privateKey: string, contact: string }
  fetcher: PushFetch
  clock?: () => number
  budgetMs?: number
}): Promise<SendReport> {
  const { store, keys, fetcher, clock = Date.now, budgetMs = 40_000 } = input
  const start = clock()
  const report: SendReport = { sent: 0, gone: 0, failed: 0, isFinished: false }
  const retry: { endpoint: string, dueAt: number }[] = []
  const signed = new Map<string, string>()

  const send = async ({ endpoint, dueAt }: { endpoint: string, dueAt: number }) => {
    // Taking it off the list first means two runs at once never send it twice.
    if (!await store.cancel(endpoint)) return
    const { origin } = new URL(endpoint)
    const authorization = signed.get(origin) ?? signVapid(endpoint, keys, start)
    signed.set(origin, authorization)
    const status = await fetcher(endpoint, {
      method: 'POST',
      headers: { authorization, ttl: String(12 * 3600), urgency: 'normal', topic: 'tab-pet-care' },
    }).then((response) => response.status, () => 0)

    if (status >= 200 && status < 300) report.sent += 1
    else if (status === 404 || status === 410) report.gone += 1
    else {
      report.failed += 1
      if (start - dueAt < GIVE_UP_AFTER) retry.push({ endpoint, dueAt })
    }
  }

  try {
    while (clock() - start < budgetMs) {
      const batch = await store.due(start, BATCH)
      if (batch.length === 0) {
        report.isFinished = true
        break
      }
      for (let i = 0; i < batch.length; i += PARALLEL) await Promise.all(batch.slice(i, i + PARALLEL).map(send))
    }
  } finally {
    // Back on the list for the next run, with their first due time so they cannot stay forever.
    for (const { endpoint, dueAt } of retry) await store.schedule(endpoint, dueAt)
  }

  return report
}

export function isSameSecret(given: string, expected: string): boolean {
  const digest = (value: string) => createHash('sha256').update(value).digest()

  return expected.length > 0 && timingSafeEqual(digest(given), digest(expected))
}
