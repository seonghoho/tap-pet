// A page of the real game whose time only moves when it is told to: every frame of a film
// is a finished picture, however slow this computer is, and its sounds land on the frame.
import { mkdirSync, writeFileSync } from 'node:fs'

export const FPS = 30
const FRAME = 1000 / FPS
const PHONE = { width: 360, height: 640 }
export const SHOT_SCALE = 2.25
// A plain spring day: no season event on show.
const DAY = new Date(2027, 4, 12, 11)

const CARE = { stats: { fullness: 88, energy: 86, cleanliness: 90 }, growth: { level: 4, exp: 10, affinityExp: 20 } }

export function petState(more = {}) {
  const at = DAY.getTime()

  return {
    version: 4,
    species: 'hamster',
    name: '콩이',
    ...CARE,
    settings: { titleMode: 'status', titleVisibility: 'always', disguiseTitleId: 'project-dashboard', titleAnimationEnabled: false, themeId: 'light', outfit: null },
    lastUpdatedAt: at,
    lastPlayedAt: at,
    ...more,
  }
}

export async function openGame(browser, base, { state = null, path = '/', wait = 0 } = {}) {
  const context = await browser.newContext({ viewport: PHONE, deviceScaleFactor: SHOT_SCALE, locale: 'ko-KR', hasTouch: true, isMobile: true })
  const page = await context.newPage()
  await page.route((url) => !url.href.startsWith(base) && !url.hostname.startsWith('fonts.'), (route) => route.abort())
  await page.clock.install({ time: DAY })
  await page.addInitScript(prepare, state)
  await page.goto(base + path)
  await page.waitForSelector('.world--live', { timeout: 40000 })
  await page.evaluate(() => document.fonts.ready)
  // Friends who live along arrive one by one.
  await page.waitForTimeout(1500 + wait)
  // (Well ahead: the page may be too busy to answer at once.)
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 20000)))
  await page.evaluate(() => window.promo.freeze())

  return page
}

function prepare(state) {
  localStorage.setItem('tab-pet:locale', 'ko')
  localStorage.setItem('tab-pet:pin-tip-dismissed', '1')
  localStorage.setItem('tab-pet:sound', '1')
  localStorage.setItem('tab-pet:snack-catch', JSON.stringify({ best: 310, ropeBest: 90, songBest: 120 }))
  if (state) localStorage.setItem('tab-pet:state', JSON.stringify(state))

  // The full picture, as on a phone with a graphics chip.
  const getParameter = WebGL2RenderingContext.prototype.getParameter
  WebGL2RenderingContext.prototype.getParameter = function (key) {
    return key === 0x9246 ? 'Adreno (TM) 740' : getParameter.call(this, key)
  }

  // The game lowers its picture when frames come slowly, so while it gets ready
  // it is told they come on time. (Ahead of the clock: its time must never run backwards.)
  const nextFrame = window.requestAnimationFrame.bind(window)
  let frameTime = performance.now() + 60000
  window.requestAnimationFrame = (callback) => nextFrame(() => callback(frameTime += 1000 / 60))

  // Drawing is what takes long; getting ready and moments that are not filmed go without.
  let isPainting = false
  for (const draw of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const paint = WebGL2RenderingContext.prototype[draw]
    WebGL2RenderingContext.prototype[draw] = function (...args) {
      if (isPainting) paint.apply(this, args)
    }
  }

  let waiting = []
  let elapsed = 0
  let tape = null
  const seen = new Map()
  // Sounds are written to a tape at film time and played back at the end.
  window.AudioContext = function () {
    tape = new OfflineAudioContext(2, 44100 * 40, 44100)
    let gains = 0
    const createGain = tape.createGain.bind(tape)
    Object.defineProperties(tape, {
      currentTime: { get: () => elapsed / 1000 },
      state: { get: () => 'running' },
      resume: { value: async () => {} },
      suspend: { value: async () => {} },
      // The second one carries the music; the film has its own.
      createGain: { value: () => {
        const gain = createGain()
        gains += 1
        if (gains === 2) gain.connect = () => gain
        return gain
      } },
    })
    return tape
  }

  window.promo = {
    freeze() {
      window.requestAnimationFrame = (callback) => waiting.push(callback)
      window.cancelAnimationFrame = (id) => { waiting[id - 1] = null }
    },
    // The start of the film: everything before was only getting ready.
    roll() {
      elapsed = 0
    },
    step(ms, isDrawn) {
      isPainting = isDrawn
      elapsed += ms
      frameTime += ms
      const callbacks = waiting
      waiting = []
      callbacks.forEach((callback) => callback?.(frameTime))
      for (const animation of document.getAnimations()) {
        const time = (seen.get(animation) ?? -ms) + ms
        seen.set(animation, time)
        if (animation.playState === 'finished') continue
        animation.pause()
        const end = animation.effect?.getComputedTiming().endTime ?? Infinity
        if (time >= end) animation.finish()
        else animation.currentTime = time
      }
    },
    async sounds(seconds) {
      if (!tape) return null
      const { getChannelData, length } = await OfflineAudioContext.prototype.startRendering.call(tape).then((b) => ({ getChannelData: b.getChannelData.bind(b), length: b.length }))
      const count = Math.min(length, Math.round(seconds * 44100))
      const pcm = new Int16Array(getChannelData(0).subarray(0, count).map((v) => Math.max(-1, Math.min(1, v)) * 32767))
      let text = ''
      const bytes = new Uint8Array(pcm.buffer)
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
      return btoa(text)
    },
  }
}

// Moves the game on without filming. `each` is told the seconds gone by, to play along.
export async function skip(page, seconds, each) {
  for (let i = 0; i < Math.round(seconds * FPS); i += 1) {
    await each?.(page, i / FPS)
    await step(page, false)
  }
}

async function step(page, isDrawn) {
  await page.clock.runFor(FRAME)
  await page.evaluate(([ms, isDrawn]) => window.promo.step(ms, isDrawn), [FRAME, isDrawn])
}

// `acts` happen at their second of the film: [[1.2, (page) => ...], ...].
// A draft keeps only every tenth picture.
export async function film(page, dir, seconds, { acts = [], each, isDraft = false } = {}) {
  mkdirSync(dir, { recursive: true })
  await page.evaluate(() => window.promo.roll())
  const todo = [...acts]
  const frames = Math.round(seconds * FPS)
  for (let i = 0; i < frames; i += 1) {
    while (todo.length && todo[0][0] <= i / FPS) await todo.shift()[1](page)
    await each?.(page, i / FPS)
    const isKept = !isDraft || i % 10 === 0
    await step(page, isKept)
    if (isKept) await page.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 95 })
  }
  const pcm = await page.evaluate((s) => window.promo.sounds(s), seconds)
  if (pcm) writeFileSync(`${dir}/sound.pcm`, Buffer.from(pcm, 'base64'))
  await page.context().close()
}

// A finger's tap, without waiting for real time to pass.
export const tap = (selector, index = 0) => (page) => page.evaluate(([selector, index]) => {
  const target = document.querySelectorAll(selector)[index]
  if (!target) throw new Error(`Nothing to tap: ${selector}`)
  target.click()
}, [selector, index])
