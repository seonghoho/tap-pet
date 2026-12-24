// How this browser can put the game on the home screen: by itself after a tap, by hand from
// the share menu (every iPhone browser), or not at all (inside KakaoTalk, Instagram, ...).
export type InstallKind = 'prompt' | 'by-hand' | 'none'

const IN_APP = /KAKAOTALK|Instagram|FBAN|FBAV|\bLine\/|NAVER|DaumApps|Twitter|TikTok/i

export function isAppleTouch(userAgent: string, maxTouchPoints: number): boolean {
  // iPads call themselves Macs, but no Mac has a touch screen.
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
}

export function getInstallKind(input: { userAgent: string, maxTouchPoints: number, isInstalled: boolean, hasPrompt: boolean }): InstallKind {
  if (input.isInstalled) return 'none'
  if (input.hasPrompt) return 'prompt'
  const isBrowser = /Safari\//.test(input.userAgent) && !IN_APP.test(input.userAgent)

  return isBrowser && isAppleTouch(input.userAgent, input.maxTouchPoints) ? 'by-hand' : 'none'
}
