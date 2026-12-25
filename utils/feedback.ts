// Already public as the contact in public/privacy.html.
export const FEEDBACK_EMAIL = 'chltjdgh3@gmail.com'
export const FEEDBACK_MAX_LENGTH = 1000
// Windows drops links to other programs that are longer than about 2,000 characters.
const LONGEST_LINK = 1900

export type FeedbackDevice = { width: number, height: number, locale: string, browser: string }

// What helps to understand a problem; the writer sees all of it before sending.
export function describeDevice({ width, height, locale, browser }: FeedbackDevice): string {
  return `(${width}×${height}, ${locale}, ${browser})`
}

export function buildFeedback(text: string, device: FeedbackDevice): string {
  return `${text.trim()}\n\n${describeDevice(device)}`
}

// A mail with everything written in it, or null when that would be too long for a link.
export function buildFeedbackMail(subject: string, body: string): string | null {
  // Mail programs expect CRLF between lines.
  const link = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replaceAll('\n', '\r\n'))}`

  return link.length <= LONGEST_LINK ? link : null
}

// A chat room or a form to use instead of mail (NUXT_PUBLIC_FEEDBACK_URL).
export function readFeedbackUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())

    return url.protocol === 'https:' ? url.href : null
  } catch {
    return null
  }
}
