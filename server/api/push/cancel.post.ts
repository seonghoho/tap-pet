import { readEndpoint } from '../../utils/push'
import { getPushConfig } from '../../utils/pushHandler'

export default defineEventHandler(async (event) => {
  const { store } = getPushConfig(event)
  const body = await readBody<Record<string, unknown>>(event)
  const endpoint = readEndpoint(body?.endpoint)
  if (!endpoint) throw createError({ statusCode: 400, statusMessage: 'Bad push address.' })

  await store.cancel(endpoint)

  return { ok: true }
})
