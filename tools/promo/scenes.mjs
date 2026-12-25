// What the film shows, scene by scene. Everything is the real game being played.
import { film, openGame, petState, skip, tap } from './stage.mjs'

const RICH = {
  coins: 640,
  owned: ['garden-campfire', 'garden-pond', 'yard-tent', 'season-blossom', 'sky-whale', 'sky-balloon', 'roof-mint'],
}
const FRIENDS = ['cat', 'rabbit'].map((species) => ({ species, name: species, growth: { level: 4 } }))
const SEED = 42

const place = (id) => (page) => page.evaluate((id) => {
  const picture = document.querySelector(`.decor img[src="/ui/decor/${id}.webp"]`)
  picture.closest('button').click()
  picture.closest('.decor').scrollIntoView({ block: 'start' })
}, id)

const openRound = async (browser, base, letter, state) => {
  const page = await openGame(browser, base, { state, path: `/?ref=share&pet=cat&challenge=${letter}${SEED}.90` })
  await tap('.snack__main')(page)

  return page
}

const point = (type, x) => (page) => page.evaluate(([type, x]) => {
  document.querySelector('.world__canvas').dispatchEvent(new PointerEvent(type, { clientX: x, clientY: 400, bubbles: true }))
}, [type, x])

// Runs under the next snack to land. Seconds count from the tap on start.
function catcher(rules) {
  const drops = rules.planRound(SEED).filter(({ kind }) => kind !== 'storm').map(({ x, at, speed }) => ({ x, landing: at + 4.85 / speed }))

  return async (page, time) => {
    const next = drops.find(({ landing }) => landing > time - 3 - 0.05)
    if (next) await point('pointermove', 180 + next.x * 78)(page)
  }
}

function jumper(rules) {
  let landing = 0
  const jumps = rules.planSwings(SEED).map(({ gap }) => (landing += gap) - 0.27)

  return async (page, time) => {
    if (jumps.length && time - 3 >= jumps[0]) {
      jumps.shift()
      await point('pointerdown', 180)(page)
    }
  }
}

// Sings back what it heard, one note at a time.
function singer(rules) {
  const tune = rules.planTune(SEED)
  let length = 3
  let turnAt = null
  let sung = 0

  return async (page, time) => {
    const isTurn = await page.evaluate(() => Boolean(document.querySelector('.snack__cue--turn')))
    if (!isTurn) {
      if (turnAt !== null) length += 1
      turnAt = null
      sung = 0
      return
    }
    turnAt ??= time
    if (sung < length && time - turnAt >= 0.35 + sung * 0.34) {
      const note = tune[sung]
      sung += 1
      await page.evaluate((key) => document.dispatchEvent(new KeyboardEvent('keydown', { key })), String(note + 1))
    }
  }
}

// Films a stretch of a round, starting `from` seconds after the tap on start.
async function filmRound(page, dir, player, from, seconds, isDraft) {
  await skip(page, from, player)
  await film(page, dir, seconds, { each: (page, time) => player(page, time + from), isDraft })
}

export const SCENES = [
  {
    id: 'tab', seconds: 3.4, title: '브라우저 탭에\n친구가 살아요',
  },
  {
    id: 'adopt', seconds: 3.2, title: '여섯 친구 중\n누구랑 살까요?',
    async shoot({ browser, base, dir, isDraft }) {
      const page = await openGame(browser, base)
      await skip(page, 1)
      await film(page, dir, this.seconds, { isDraft, acts: [1, 2, 3].map((n) => [n * 0.8 - 0.1, tap('.adopt__arrow--next')]) })
    },
  },
  {
    id: 'care', seconds: 3.6, title: '쓰다듬고\n밥도 주고',
    async shoot({ browser, base, dir, isDraft }) {
      const page = await openGame(browser, base, { state: petState({ stats: { fullness: 62, energy: 86, cleanliness: 90 } }) })
      await skip(page, 1)
      await film(page, dir, this.seconds, { isDraft, acts: [[0.3, tap('.plate__face')], [1.5, tap('.care', 0)]] })
    },
  },
  {
    id: 'decor', seconds: 3.6, title: '우리 섬을\n마음대로 꾸며요',
    async shoot({ browser, base, dir, isDraft }) {
      const page = await openGame(browser, base, { state: petState({ species: 'rabbit', name: '토리', island: { ...RICH, placed: {} } }) })
      await tap('.rail__item img[src="/ui/closet.webp"]')(page)
      await skip(page, 1.5)
      await film(page, dir, this.seconds, { isDraft, acts: [[0.4, place('garden-campfire')], [1.1, place('yard-tent')], [1.8, place('season-blossom')], [2.5, place('sky-balloon')]] })
    },
  },
  {
    id: 'night', seconds: 3.2, title: '밤이면 모닥불 옆에서\n새근새근',
    async shoot({ browser, base, dir, isDraft }) {
      const settings = { ...petState().settings, themeId: 'dark' }
      const state = petState({ settings, friends: FRIENDS, growth: { level: 12, exp: 40, affinityExp: 200 }, island: { ...RICH, placed: { garden: 'garden-campfire', yard: 'yard-tent', sky: 'sky-whale' } } })
      const page = await openGame(browser, base, { state, wait: 6000 })
      await skip(page, 3)
      await film(page, dir, this.seconds, { isDraft })
    },
  },
  {
    id: 'snack', seconds: 3, title: '쉬는 시간에\n간식 받기 한 판', tune: 'round',
    async shoot({ browser, base, dir, rules, isDraft }) {
      const page = await openRound(browser, base, '', petState({ species: 'dog', name: '보리' }))
      await filmRound(page, dir, catcher(rules), 9, this.seconds, isDraft)
    },
  },
  {
    id: 'rope', seconds: 2.8, title: '박자 맞춰\n폴짝, 줄넘기', tune: 'round',
    async shoot({ browser, base, dir, rules, isDraft }) {
      const page = await openRound(browser, base, 'r', petState({ species: 'cat', name: '몽이' }))
      await filmRound(page, dir, jumper(rules), 6, this.seconds, isDraft)
    },
  },
  {
    id: 'song', seconds: 3.4, title: '버섯 합창단\n따라 부르기', tune: 'round',
    async shoot({ browser, base, dir, rules, isDraft }) {
      const page = await openRound(browser, base, 's', petState({ species: 'penguin', name: '뚜비' }))
      await filmRound(page, dir, singer(rules), 4.6, this.seconds, isDraft)
    },
  },
  {
    id: 'end', seconds: 3.4,
  },
]
