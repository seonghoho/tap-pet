import type { H3Event } from 'h3'
import { type PushFetch, type PushStore, createPushStore } from './push'

export type PushConfig = {
  store: PushStore
  keys: { publicKey: string, privateKey: string, contact: string }
  fetcher: PushFetch
}

export function getPushConfig(event: H3Event): PushConfig {
  const config = useRuntimeConfig(event)
  const publicKey = String(config.public.pushKey || '')
  const privateKey = String(config.pushPrivateKey || '')
  const contact = String(config.pushContact || '')
  // The names Vercel gives these when Redis storage is connected to the project.
  const url = process.env.KV_REST_API_URL ?? ''
  const token = process.env.KV_REST_API_TOKEN ?? ''

  if (!publicKey || !privateKey || !contact || !url || !token) {
    throw createError({ statusCode: 503, statusMessage: 'Push is not configured.' })
  }
  const fetcher = fetch as unknown as PushFetch

  return { store: createPushStore(url, token, fetcher), keys: { publicKey, privateKey, contact }, fetcher }
}
