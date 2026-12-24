import { readDueAt, readEndpoint } from '../../utils/push'
import { getPushConfig } from '../../utils/pushHandler'

// "Call me back at this time." Sent whenever the game is left; the latest time wins.
export default defineEventHandler(async (event) => {
  const { store } = getPushConfig(event)
  const body = await readBody<Record<string, unknown>>(event)
  const endpoint = readEndpoint(body?.endpoint)
  const dueAt = readDueAt(body?.dueAt, Date.now())
  if (!endpoint || dueAt === null) throw createError({ statusCode: 400, statusMessage: 'Bad push address or time.' })

  await store.schedule(endpoint, dueAt)

  return { ok: true }
})
