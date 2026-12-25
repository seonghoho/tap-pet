// Makes the introduction: a film to post (1080×1920, with sound), five pictures (1080×1350)
// and one wide picture (1600×900). Needs ffmpeg and a built game that is running.
//
//   npm run build && node .output/server/index.mjs     (in another terminal)
//   npm run promo                                      everything, about 12 minutes
//   npm run promo -- --draft                           a contact sheet of every scene, about 2 minutes
//   npm run promo -- --only=care,end                   films those again and keeps the rest
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'
import { FPS, openGame, petState } from './stage.mjs'
import { SCENES } from './scenes.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const base = process.env.PROMO_URL ?? 'http://127.0.0.1:3000'
const isDraft = process.argv.includes('--draft')
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7).split(',')
const out = resolve(root, 'promo')
const work = resolve(out, isDraft ? '.draft' : '.work')
const ADDRESS = 'tap-pet.seonghoho.com'
const FADE = 0.3
const WIDTH = 1080
const HEIGHT = 1920
// Where the phone's screen sits in the film.
const SCREEN = { x: 135, y: 420, width: 810, height: 1440, round: 64 }

mkdirSync(work, { recursive: true })
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args.map(String)], { stdio: ['ignore', 'inherit', 'inherit'] })
const picture = (path) => `data:image/webp;base64,${readFileSync(resolve(root, 'public', path)).toString('base64')}`
const jpeg = (path) => `data:image/jpeg;base64,${readFileSync(path).toString('base64')}`

async function bundle(contents, format) {
  const { outputFiles } = await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, write: false, format, globalName: 'promoSound', alias: { '~': root } })

  return outputFiles[0].text
}

const rules = await import(`data:text/javascript;base64,${Buffer.from(await bundle(
  `export { planRound } from './game/snackCatch'; export { planSwings } from './game/jumpRope'; export { planTune } from './game/copySong'`, 'esm',
)).toString('base64')}`)

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
})

try {
  for (const scene of SCENES) {
    const dir = resolve(work, scene.id)
    if (only ? !only.includes(scene.id) : !isDraft && isFilmed(scene, dir)) continue
    const since = Date.now()
    rmSync(dir, { recursive: true, force: true })
    if (scene.shoot) await scene.shoot({ browser, base, dir, rules, isDraft })
    else await filmPage(scene.id === 'tab' ? await tabPage() : endPage(), dir, scene.seconds)
    console.log(`${scene.id}: ${Math.round((Date.now() - since) / 1000)}s`)
  }
  if (isDraft) contactSheet()
  else {
    await cutFilm()
    await drawPictures()
  }
} finally {
  await browser.close()
}

function framesOf(dir) {
  return existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.jpg')).sort() : []
}

function isFilmed(scene, dir) {
  return framesOf(dir).length === Math.round(scene.seconds * FPS)
}

function contactSheet() {
  SCENES.forEach((scene, i) => {
    const frames = framesOf(resolve(work, scene.id))
    const list = Array.from({ length: 11 }, (_, k) => frames[Math.min(k, frames.length - 1)])
    writeFileSync(resolve(work, 'list.txt'), list.map((name) => `file '${resolve(work, scene.id, name)}'`).join('\n'))
    ffmpeg('-f', 'concat', '-safe', 0, '-i', resolve(work, 'list.txt'), '-vf', 'scale=170:302,tile=11x1', '-frames:v', 1, resolve(work, `row${i}.png`))
  })
  ffmpeg(...SCENES.flatMap((_, i) => ['-i', resolve(work, `row${i}.png`)]), '-filter_complex', `vstack=inputs=${SCENES.length}`, resolve(out, 'draft.png'))
}

// The scenes, cut together with their words, the game's own sounds and its music.
async function cutFilm() {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } })
  for (const { id, title } of SCENES) {
    if (!title || id === 'tab') continue
    await page.setContent(look(`<style>${mask()}</style><div class="front"><div class="hill"></div></div><h1 class="title">${title}</h1><div class="edge"></div>`, 'transparent'))
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: resolve(work, `${id}.png`), omitBackground: true })
  }

  const starts = []
  let end = 0
  for (const { seconds } of SCENES) {
    starts.push(Math.max(0, end - (starts.length ? FADE : 0)))
    end = starts.at(-1) + seconds
  }
  writeFileSync(resolve(work, 'music.pcm'), await playMusic(page, starts, end))
  await page.close()

  const inputs = []
  const filters = []
  let count = 0
  const add = (...args) => {
    inputs.push(...args)
    count += 1

    return count - 1
  }
  SCENES.forEach(({ id }, i) => {
    const frames = add('-framerate', FPS, '-i', resolve(work, id, '%04d.jpg'))
    const front = resolve(work, `${id}.png`)
    const settle = `setsar=1,fps=${FPS},format=yuv420p,settb=1/${FPS}`
    if (!existsSync(front)) {
      filters.push(`[${frames}:v]scale=${WIDTH}:${HEIGHT},${settle}[v${i}]`)
      return
    }
    filters.push(`[${frames}:v]scale=${SCREEN.width}:${SCREEN.height},pad=${WIDTH}:${HEIGHT}:${SCREEN.x}:${SCREEN.y}[s${i}]`)
    filters.push(`[s${i}][${add('-i', front)}:v]overlay=0:0,${settle}[v${i}]`)
  })
  let last = 'v0'
  for (let i = 1; i < SCENES.length; i += 1) {
    filters.push(`[${last}][v${i}]xfade=transition=fade:duration=${FADE}:offset=${starts[i].toFixed(3)}[x${i}]`)
    last = `x${i}`
  }

  const pcm = (path) => add('-f', 's16le', '-ar', 44100, '-ac', 1, '-i', path)
  const voices = [`[${pcm(resolve(work, 'music.pcm'))}:a]`]
  SCENES.forEach(({ id }, i) => {
    const path = resolve(work, id, 'sound.pcm')
    if (!existsSync(path)) return
    filters.push(`[${pcm(path)}:a]adelay=${Math.round(starts[i] * 1000)}[a${i}]`)
    voices.push(`[a${i}]`)
  })
  filters.push(`${voices.join('')}amix=inputs=${voices.length}:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5,afade=t=out:st=${(end - 0.8).toFixed(2)}:d=0.8[sound]`)
  ffmpeg(...inputs, '-filter_complex', filters.join(';'), '-map', `[${last}]`, '-map', '[sound]', '-t', end.toFixed(3),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', 20, '-pix_fmt', 'yuv420p', '-r', FPS, '-c:a', 'aac', '-b:a', '160k', '-ar', 44100, '-movflags', '+faststart', resolve(out, 'tab-pet.mp4'))
  console.log(`tab-pet.mp4: ${end.toFixed(1)}s`)
}

// The island's tune, then the round's while the games are on.
async function playMusic(page, starts, seconds) {
  await page.addScriptTag({ content: await bundle(`export { SoundBox } from './game/sound'`, 'iife') })
  const games = SCENES.findIndex(({ tune }) => tune === 'round')
  const after = SCENES.findLastIndex(({ tune }) => tune === 'round') + 1
  const parts = [['island', 0, starts[games]], ['round', starts[games], starts[after]], ['island', starts[after], seconds]]
  const text = await page.evaluate(async ([parts, seconds]) => {
    const mix = new Float32Array(Math.ceil(seconds * 44100))
    for (const [tune, from, to] of parts) {
      const context = new OfflineAudioContext(1, Math.ceil((to - from + 0.5) * 44100), 44100)
      const box = new window.promoSound.SoundBox(context)
      box.setTune(tune)
      box.schedule(to - from - 0.3)
      const sound = (await context.startRendering()).getChannelData(0)
      const at = Math.round(from * 44100)
      for (let i = 0; i < sound.length && at + i < mix.length; i += 1) mix[at + i] += sound[i]
    }
    const bytes = new Uint8Array(new Int16Array(mix.map((v) => Math.max(-1, Math.min(1, v)) * 32767)).buffer)
    let text = ''
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192))
    return btoa(text)
  }, [parts, seconds])

  return Buffer.from(text, 'base64')
}

async function drawPictures() {
  const page = await browser.newPage()
  const moment = (id, at) => jpeg(resolve(work, id, framesOf(resolve(work, id))[Math.round(at * FPS)]))
  const stills = [['care', 2.6], ['decor', 3.3], ['night', 1.6], ['snack', 1.5], ['adopt', 0.5]]
  await page.setViewportSize({ width: 1080, height: 1350 })
  for (const [i, [id, at]] of stills.entries()) {
    const { title } = SCENES.find((scene) => scene.id === id)
    await page.setContent(look(`<div class="hill"></div><h1 class="title" style="top:64px">${title}</h1><img class="phone" style="left:195px;top:350px;width:690px" src="${moment(id, at)}">`))
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: resolve(out, `${i + 1}-${id}.png`) })
  }

  await page.setViewportSize({ width: 1600, height: 900 })
  await page.setContent(look(`<div class="hill" style="bottom:-300px;height:520px"></div>
    <div style="position:absolute;left:90px;top:250px;width:560px"><h1 style="font-size:128px;line-height:1">Tab Pet</h1><p style="font-size:42px;margin-top:34px">브라우저 탭에 사는<br>말랑한 3D 친구를 키워요</p><p class="pill" style="margin-top:40px">${ADDRESS}</p></div>
    ${[['care', 2.6, 664, 200], ['decor', 3.3, 968, 130], ['snack', 1.5, 1272, 200]].map(([id, at, x, y]) => `<img class="phone" style="border-width:8px;border-radius:44px;left:${x}px;top:${y}px;width:288px" src="${moment(id, at)}">`).join('')}`))
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: resolve(out, 'wide.png') })
}

// The film's own look: the game's sky, a grassy hill and doughy type.
function look(body, background = 'linear-gradient(#7ccbff, #c4ebff 60%, #fff4dc)') {
  return `<!doctype html><html lang="ko"><meta charset="utf-8">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bagel+Fat+One&family=Noto+Sans+KR:wght@700&display=block">
  <style>
    * { box-sizing: border-box; margin: 0; }
    body { background: ${background}; color: #4b2f4f; font: 700 40px/1.4 "Noto Sans KR", sans-serif; height: 100vh; overflow: hidden; position: relative; word-break: keep-all; }
    h1 { font-family: "Bagel Fat One", sans-serif; font-weight: 400; }
    .title { font-size: 104px; left: 0; line-height: 1.22; position: absolute; text-align: center; top: 104px; white-space: pre-line; width: 100%; }
    .hill { background: #a4dc78; border-radius: 50%; bottom: -330px; height: 900px; left: -15%; position: absolute; width: 130%; }
    .phone { border: 14px solid #fffdf8; border-radius: 74px; box-shadow: 0 30px 70px rgb(60 30 70 / .3); position: absolute; }
    .pill { background: #fffdf8; border-radius: 99px; display: inline-block; font-size: 36px; padding: 14px 34px; }
  </style>${body}</html>`
}

// Everything but the phone's screen, which stays see-through.
function mask() {
  const { x, y, width, height, round } = SCREEN
  const hole = `<svg xmlns='http://www.w3.org/2000/svg' width='${WIDTH}' height='${HEIGHT}'><path fill-rule='evenodd' d='M0 0h${WIDTH}v${HEIGHT}H0z M${x + round} ${y}h${width - 2 * round}a${round} ${round} 0 0 1 ${round} ${round}v${height - 2 * round}a${round} ${round} 0 0 1 -${round} ${round}h-${width - 2 * round}a${round} ${round} 0 0 1 -${round} -${round}v-${height - 2 * round}a${round} ${round} 0 0 1 ${round} -${round}z'/></svg>`

  return `
    .front { background: linear-gradient(#7ccbff, #c4ebff 60%, #fff4dc); inset: 0; -webkit-mask: url("data:image/svg+xml,${encodeURIComponent(hole).replaceAll("'", '%27')}"); position: absolute; }
    .edge { border: 14px solid #fffdf8; border-radius: ${round + 12}px; height: ${height + 26}px; left: ${x - 13}px; position: absolute; top: ${y - 13}px; width: ${width + 26}px; }`
}

// Films a page of our own by setting all its animations to each moment.
async function filmPage(html, dir, seconds) {
  mkdirSync(dir, { recursive: true })
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } })
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  for (let i = 0; i < Math.round(seconds * FPS); i += isDraft ? 10 : 1) {
    await page.evaluate((time) => document.getAnimations().forEach((animation) => {
      animation.pause()
      animation.currentTime = time
    }), (i / FPS) * 1000)
    await page.screenshot({ path: resolve(dir, `${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95 })
  }
  await page.close()
}

// The icon and the title the game really gives its tab, content and then hungry.
async function tabPage() {
  const [happy, hungry] = await Promise.all([88, 8].map(async (fullness) => {
    const page = await openGame(browser, base, { state: petState({ species: 'cat', name: '몽이', stats: { fullness, energy: 86, cleanliness: 90 } }) })
    const tab = await page.evaluate(() => ({ title: document.title, icon: document.querySelector('link[rel~="icon"]').href }))
    await page.context().close()

    return tab
  }))
  const tab = (icon, title, more = '') => `<div class="tab ${more}">${icon}<span>${title}</span></div>`
  const plain = (color) => `<i style="background:${color}"></i>`

  return look(`<style>
    .window { background: #fffdf8; border-radius: 44px; box-shadow: 0 30px 70px rgb(60 30 70 / .25); height: 500px; left: 60px; overflow: hidden; position: absolute; top: 470px; width: 960px; }
    .tabs { background: #d9e6f2; display: flex; gap: 8px; height: 118px; padding: 20px 20px 0; }
    .tab { align-items: center; background: #ecf3f9; border-radius: 24px 24px 0 0; display: flex; flex: 0 0 205px; font-size: 28px; gap: 14px; overflow: hidden; padding: 0 20px; white-space: nowrap; }
    .tab--on { background: #fffdf8; }
    .tab--pet { flex-basis: 420px; position: relative; }
    .tab i { border-radius: 8px; flex: none; height: 34px; width: 34px; }
    .tab img { height: 60px; width: 60px; }
    .line { background: #eee7e0; border-radius: 14px; height: 28px; margin: 34px 44px 0; }
    .big { left: 290px; position: absolute; top: 1060px; width: 500px; }
    .big img { display: block; width: 100%; }
    .say { background: #fffdf8; border-radius: 40px; box-shadow: 0 16px 40px rgb(60 30 70 / .2); font-size: 50px; left: 50%; padding: 20px 44px; position: absolute; top: 1610px; translate: -50% 0; white-space: nowrap; }
    .bob { animation: bob 1.1s ease-in-out infinite alternate; }
    @keyframes bob { from { transform: translateY(10px) rotate(-2deg) } to { transform: translateY(-14px) rotate(2deg) } }
    .before { animation: gone .01s 1.7s both; } .after { animation: come .01s 1.7s both; }
    .stack { display: grid; } .stack > * { grid-area: 1 / 1; align-items: center; display: flex; gap: 14px; }
    @keyframes gone { to { opacity: 0 } } @keyframes come { from { opacity: 0 } }
    .pop { animation: pop .45s 1.7s cubic-bezier(.3,1.6,.5,1) both; } @keyframes pop { from { scale: .8 } }
  </style><div class="hill"></div><h1 class="title">${SCENES[0].title}</h1>
  <div class="window"><div class="tabs">${tab(plain('#7aa7e8'), '메일')}
    <div class="tab tab--pet stack"><div class="before"><img src="${happy.icon}"><span>${happy.title}</span></div><div class="after"><img src="${hungry.icon}"><span>${hungry.title}</span></div></div>
    ${tab(plain('#8fc98a'), '보고서', 'tab--on')}</div>
    <div class="line" style="width:52%"></div><div class="line" style="width:84%"></div><div class="line" style="width:76%"></div><div class="line" style="width:80%"></div></div>
  <div class="big pop"><div class="bob stack"><img class="before" src="${happy.icon}"><img class="after" src="${hungry.icon}"></div></div>
  <div class="say after">배고프면 살짝 티를 내요</div>`)
}

function endPage() {
  const friends = ['hedgehog', 'dog', 'cat', 'hamster', 'rabbit', 'penguin']

  return look(`<style>
    .pals { left: 60px; position: absolute; top: 880px; width: 960px; }
    .pals img { position: absolute; width: 400px; animation: hop .56s ease-out infinite alternate, in .5s cubic-bezier(.3,1.5,.5,1) both; }
    @keyframes hop { to { transform: translateY(-34px) } } @keyframes in { from { opacity: 0; scale: .4 } }
    .up { animation: up .5s .15s cubic-bezier(.3,1.5,.5,1) both; } @keyframes up { from { opacity: 0; translate: 0 60px } }
  </style><div class="hill"></div>
  <div class="up" style="position:absolute;top:260px;width:100%;text-align:center"><h1 style="font-size:210px;line-height:1.1">Tab Pet</h1><p style="font-size:58px;margin-top:24px">가입 없이 바로 시작해요</p><p class="pill" style="font-size:54px;margin-top:44px;padding:20px 52px">${ADDRESS}</p></div>
  <div class="pals">${friends.map((id, i) => `<img style="left:${(i % 3) * 280}px;top:${i < 3 ? 0 : 330}px;animation-delay:${-i * 0.19}s, ${0.25 + i * 0.07}s" src="${picture(`pets/${id}.webp`)}">`).join('')}</div>`)
}
