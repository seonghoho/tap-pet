import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FEEDBACK_EMAIL, buildFeedback, buildFeedbackMail, readFeedbackUrl } from '~/utils/feedback'

const DEVICE = { width: 390, height: 844, locale: 'ko', browser: 'Test/1.0' }

describe('feedback', () => {
  it('writes the words and the device into the mail', () => {
    const body = buildFeedback('  귀여워요 & 더 주세요?\n#1 ', DEVICE)
    const link = new URL(buildFeedbackMail('의견', body)!)
    expect(link.pathname).toBe(FEEDBACK_EMAIL)
    expect(link.searchParams.get('subject')).toBe('의견')
    expect(link.searchParams.get('body')).toBe('귀여워요 & 더 주세요?\r\n#1\r\n\r\n(390×844, ko, Test/1.0)')
  })

  it('does not make a link too long to open', () => {
    expect(buildFeedbackMail('의견', buildFeedback('가'.repeat(1000), DEVICE))).toBeNull()
    expect(buildFeedbackMail('의견', '')).not.toBeNull()
  })

  it('writes to the address the privacy page names', () => {
    expect(readFileSync('public/privacy.html', 'utf8')).toContain(FEEDBACK_EMAIL)
  })

  it('opens only https addresses', () => {
    expect(readFeedbackUrl(' https://open.kakao.com/o/abc ')).toBe('https://open.kakao.com/o/abc')
    for (const value of ['', undefined, 'javascript:alert(1)', 'http://a.test', 'open.kakao.com/o/abc']) expect(readFeedbackUrl(value)).toBeNull()
  })
})
