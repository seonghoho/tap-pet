import { isSameSecret, sendDuePushes } from '../../utils/push'
import { getPushConfig } from '../../utils/pushHandler'

// Called on a schedule (nuxt.config.ts). Vercel adds CRON_SECRET to its own calls.
export default defineEventHandler(async (event) => {
  const given = (getHeader(event, 'authorization') ?? '').replace(/^Bearer /, '')
  if (!isSameSecret(given, process.env.CRON_SECRET ?? '')) throw createError({ statusCode: 401, statusMessage: 'Not allowed.' })

  return sendDuePushes(getPushConfig(event))
})
