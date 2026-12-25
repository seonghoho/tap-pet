import { expect, test, type Page } from '@playwright/test'
import { seedPet } from './seed'
import { planTune } from '../game/copySong'
import { getWeeklyChallenge } from '../utils/weeklyChallenge'

async function adopt(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('radio', { name: /고양이/ }).click()
  await page.getByRole('button', { name: '같이 살기 시작' }).click()
  await expect(page.locator('.care--feed')).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tab-pet:locale', 'ko'))
})

test('first visit offers all six friends', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('radio')).toHaveCount(6)
  await expect(page.getByRole('button', { name: '같이 살기 시작' })).toBeVisible()
})

test('the 3D world draws the pet', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await expect(page.locator('.world--live')).toBeVisible({ timeout: 20_000 })

  // A blank or single-colour canvas means the scene failed to render.
  const png = await page.locator('.world__canvas').screenshot()
  const colors = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0, 64, 64)
    const { data } = context.getImageData(0, 0, 64, 64)
    const seen = new Set<string>()
    for (let i = 0; i < data.length; i += 4) seen.add(`${data[i]! >> 4},${data[i + 1]! >> 4},${data[i + 2]! >> 4}`)

    return seen.size
  }, png.toString('base64'))
  expect(colors).toBeGreaterThan(40)
})

test('without WebGL the game still works with a still picture', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof original
  })
  await seedPet(page)
  await page.goto('/')

  await expect(page.locator('.world__still')).toBeVisible()
  await page.locator('.care--sleep').click()
  await expect(page.locator('.dock__left')).toContainText('7/10')
})

test('adopting a pet opens its home, and it is still there after a reload', async ({ page }) => {
  await adopt(page)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('몽이')
  await expect(page.locator('.care')).toHaveCount(4)

  await page.reload()
  await expect(page.locator('.care--feed')).toBeVisible()
})

test('a corrupted save falls back to adoption', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tab-pet:state', '{not really json'))
  await page.goto('/')

  await expect(page.getByRole('radio', { name: /고양이/ })).toBeVisible()
})

test('document.title is non-empty after the app mounts', async ({ page }) => {
  await page.goto('/')
  await expect.poll(async () => (await page.title()).length).toBeGreaterThan(0)
})

test('returning after absence shows a return report', async ({ page }) => {
  await seedPet(page, { hoursAway: 3 })
  await page.goto('/')

  const report = page.locator('.return-report')
  await expect(report).toContainText('몇 시간 자리 비운 사이')
  await expect(report).toContainText('콩이')
})

test('recommended care completes the daily goal and the reward can be claimed once', async ({ page }) => {
  await adopt(page)
  await page.locator('.care--recommended').click()
  await expect(page.locator('.rail__item--alert')).toBeVisible({ timeout: 8000 })

  await page.getByRole('button', { name: '오늘 목표' }).click()
  await expect(page.locator('.goal')).toHaveCount(3)
  const claim = page.getByRole('button', { name: '추천대로 한 번 돌보기: 보상 받기' })
  await claim.click()
  await expect(claim).toHaveCount(0)
  await expect(page.locator('.goal--claimed')).toHaveCount(1)
  await expect(page.locator('.purse')).toContainText('20')
})

test('only one care runs at a time', async ({ page }) => {
  await adopt(page)
  // The care only lasts a moment, so click and read inside the page: on a slow machine
  // it can be over before a click from outside returns.
  const dock = await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('.care--feed')!.click()
    await new Promise((resolve) => setTimeout(resolve))

    return {
      active: document.querySelectorAll('.care--active').length,
      disabled: document.querySelectorAll('.care:disabled').length,
      recommended: document.querySelectorAll('.care--recommended').length,
    }
  })
  expect(dock).toEqual({ active: 1, disabled: 4, recommended: 0 })
})

test('when care runs out the pet rests, and one recharge brings it back', async ({ page }) => {
  await seedPet(page, { careUsed: 10 })
  await page.goto('/')

  await expect(page.locator('.dock__rest')).toBeVisible()
  await expect(page.locator('.care--feed')).toBeDisabled()
  await page.locator('.dock__rest button').click()
  await expect(page.locator('.dock__rest')).toHaveCount(0)
  await expect(page.locator('.care--feed')).toBeEnabled()
})

test('levelling up shows a celebration card', async ({ page }) => {
  await seedPet(page, { level: 1, exp: 99 })
  await page.goto('/')
  await page.locator('.care--feed').click()

  const card = page.locator('.celebration')
  await expect(card).toBeVisible({ timeout: 8000 })
  await expect(card).toContainText('2')
  await page.locator('.celebration__close').click()
  await expect(card).toHaveCount(0)
})

test('outfits can be tried on for free, but only an owned one is saved', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await page.getByRole('button', { name: '꾸미기', exact: true }).click()
  await page.getByRole('button', { name: '옷', exact: true }).click()
  const hat = page.locator('.closet__item').nth(1)
  await hat.click()
  await expect(page.locator('.closet__hint')).toBeVisible()

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:state')!).settings.outfit ?? null)
  expect(saved).toBeNull()
})

test('coins buy something for the island, and it is still there after a reload', async ({ page }) => {
  await seedPet(page, { level: 5 })
  await page.goto('/')
  // Four levels reached before coins existed: 120 coins to start with.
  await page.getByRole('button', { name: /^코인 120개/ }).click()

  const whale = page.getByRole('button', { name: /하늘 고래/ })
  await whale.click()
  await expect(page.locator('.offer')).toContainText('코인 680개만 더')
  const mat = page.getByRole('button', { name: /소풍 돗자리/ })
  await mat.click()
  await expect(whale).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: '100에 데려오기' }).click()
  await expect(mat).toContainText('놓여 있어요')
  await expect(page.locator('.purse')).toContainText('20')

  await page.reload()
  await page.locator('.purse').click()
  await expect(mat).toHaveAttribute('aria-pressed', 'true')
  await mat.click()
  await expect(mat).toContainText('넣어뒀어요')
})

test('the pet can be renamed in settings', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await page.getByRole('button', { name: '설정' }).click()
  const name = page.locator('.sheet input').first()
  await name.fill('모찌')
  await name.blur()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('모찌')
})

test('a second friend moves in, and the first comes back as it was', async ({ page }) => {
  await seedPet(page, { coins: 350, level: 4 })
  await page.goto('/')
  await expect(page.locator('.world--live')).toBeVisible({ timeout: 20_000 })
  // Enough coins for the first time: the menu points at the friend book, and opens it.
  await expect(page.locator('.rail__item--alert')).toContainText('성장')
  await page.getByRole('button', { name: '성장', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: '성장' })
  await expect(sheet).toContainText('1/6')
  await sheet.getByRole('button', { name: /토끼/ }).click()
  await sheet.getByRole('textbox').fill('달이')
  await sheet.getByRole('button', { name: '300에 초대하기' }).click()

  await expect(page.getByRole('dialog', { name: '달이, 어서 와!' })).toContainText('2/6')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('달이')
  await expect(page.locator('.plate__level')).toContainText('Lv.1')
  await expect(page.locator('.purse')).toContainText('50')

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('달이')
  await page.getByRole('button', { name: '성장', exact: true }).click()
  await sheet.getByRole('button', { name: '친구 도감' }).click()
  await sheet.getByRole('button', { name: /고양이/ }).click()
  await expect(sheet).toContainText('코인 550개만 더')
  await sheet.getByRole('button', { name: /콩이/ }).click()
  await sheet.getByRole('button', { name: '콩이 부르기' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('콩이')
  await expect(page.locator('.plate__level')).toContainText('Lv.4')
})

test('a full round of the mini game counts, rewards, and offers a dare', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile-chrome', 'a real 30-second round; once is enough')
  test.setTimeout(150_000)
  await seedPet(page)
  await page.goto('/')
  await page.locator('.rail__item--game').click()
  await page.locator('.snack__main').click()
  await expect(page.locator('.care--feed')).toBeHidden()

  const width = page.viewportSize()!.width
  const result = page.getByTestId('final-score')
  for (let i = 0; !(await result.isVisible()); i += 1) {
    await page.mouse.move(width * (0.5 + 0.25 * Math.sin(i / 3)), 500)
    await page.waitForTimeout(200)
  }

  const score = Number((await result.textContent())!.replace(/\D/g, ''))
  expect(score).toBeGreaterThan(0)
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:snack-catch')!))
  expect(record).toMatchObject({ best: score, rewarded: 1 })
  // Browsers that cannot share files save the card instead: a film, or a photo on slow machines.
  await page.getByRole('button', { name: '친구에게 도전장 보내기' }).click()
  const card = page.getByRole('dialog', { name: '친구 카드' })
  const saved = page.waitForEvent('download', { timeout: 60_000 })
  await card.getByRole('button', { name: '저장하기' }).click({ timeout: 60_000 })
  expect((await saved).suggestedFilename()).toMatch(/^tab-pet-hamster\.(mp4|webm|png)$/)
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  // Only the card closed, not the game behind it.
  await expect(result).toBeVisible()

  await page.getByRole('button', { name: '게임 그만하기' }).click()
  await expect(page.locator('.care--feed')).toBeVisible()
})

test('the jump rope can be picked, ends after three trips, and keeps its own record', async ({ page }) => {
  test.setTimeout(120_000)
  await seedPet(page)
  await page.addInitScript(() => localStorage.setItem('tab-pet:snack-catch', JSON.stringify({ best: 310 })))
  await page.goto('/')
  await page.locator('.rail__item--game').click()
  const intro = page.getByRole('dialog', { name: '간식 받기' })
  await expect(intro).toContainText('310점')
  await intro.getByRole('button', { name: /^줄넘기/ }).click()
  await page.locator('.snack__main').click()
  await expect(page.getByRole('img', { name: '남은 기회 3' })).toBeVisible()

  const result = page.getByTestId('final-score')
  for (let i = 0; !(await result.isVisible()); i += 1) {
    if (i % 2) await page.keyboard.press('Space')
    else await page.locator('.world__canvas').dispatchEvent('pointerdown', { clientX: 100, clientY: 400 })
    await page.waitForTimeout(450)
  }

  const score = Number((await result.textContent())!.replace(/\D/g, ''))
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:snack-catch')!))
  expect(record).toMatchObject({ best: 310, ropeBest: score, last: 'rope' })
  await page.getByRole('button', { name: '게임 고르기' }).click()
  await expect(page.getByRole('button', { name: /^줄넘기/ })).toHaveAttribute('aria-pressed', 'true')
})

test('a jump-rope dare opens the jump rope', async ({ page }) => {
  await seedPet(page)
  await page.goto('/?ref=share&pet=cat&challenge=r42.200#by=%EB%AA%BD%EC%9D%B4')

  const card = page.getByRole('dialog', { name: '줄넘기' })
  await expect(card).toContainText('몽이의 도전장', { timeout: 20_000 })
  await expect(card).toContainText('줄넘기 200점')
})

test('the friend card can be a photo, and closing it keeps the sheet open', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await page.getByRole('button', { name: '성장', exact: true }).click()
  await page.getByRole('button', { name: '친구 카드 공유하기' }).click()
  const card = page.getByRole('dialog', { name: '친구 카드' })
  const photo = card.getByRole('button', { name: '사진' })
  const save = card.getByRole('button', { name: '저장하기' })
  // Machines too slow to film go straight to the photo.
  await expect(photo.or(save).first()).toBeVisible()
  await page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('.share-sheet__kinds button')][1]?.click())
  const saved = page.waitForEvent('download', { timeout: 60_000 })
  await save.click({ timeout: 60_000 })
  expect((await saved).suggestedFilename()).toBe('tab-pet-hamster.png')
  // Even when nothing in the card has the focus.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: '성장' })).toBeVisible()
})

test('everyone who lives together fits on one card', async ({ page }) => {
  await seedPet(page, { friends: [{ species: 'cat', name: '나비' }, { species: 'dog', name: '몽이' }] })
  await page.goto('/')
  await page.getByRole('button', { name: '성장', exact: true }).click()
  await page.getByRole('button', { name: '친구 도감' }).click()
  await page.getByRole('button', { name: '모두 함께 사진 찍기' }).click()
  const card = page.getByRole('dialog', { name: '친구 카드' })
  await expect(card.getByRole('img', { name: '콩이네 친구들' })).toBeVisible()
  await page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('.share-sheet__kinds button')][1]?.click())
  const saved = page.waitForEvent('download', { timeout: 60_000 })
  await card.getByRole('button', { name: '저장하기' }).click({ timeout: 60_000 })
  expect((await saved).suggestedFilename()).toBe('tab-pet-hamster.png')
})

test('a dare link opens the game with the friend\'s score, once', async ({ page }) => {
  await seedPet(page)
  await page.goto('/?ref=share&pet=cat&challenge=42.300#by=%EB%AA%BD%EC%9D%B4')

  const card = page.getByRole('dialog', { name: '간식 받기' })
  await expect(card).toContainText('몽이의 도전장', { timeout: 20_000 })
  await expect(card).toContainText('300점')
  // The friend's pet name does not linger where analytics could read it.
  expect(page.url()).not.toContain('by=')
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  expect(page.url()).not.toContain('challenge')
})

test('a newcomer with a dare adopts first, then plays', async ({ page }) => {
  await page.goto('/?ref=share&pet=rabbit&challenge=42.300#by=%EB%AA%BD%EC%9D%B4')

  await expect(page.locator('.adopt__invite')).toContainText('300점')
  await page.getByRole('button', { name: '같이 살기 시작' }).click()
  await expect(page.getByRole('dialog', { name: '간식 받기' })).toContainText('몽이의 도전장', { timeout: 20_000 })
})

test('sound is off until it is turned on, and stays on', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await page.getByRole('button', { name: '설정', exact: true }).click()
  const sound = page.getByRole('checkbox', { name: /소리/ })
  await expect(sound).not.toBeChecked()
  await sound.check()
  await page.reload()
  await page.getByRole('button', { name: '설정', exact: true }).click()
  await expect(sound).toBeChecked()
})

test('suggested names follow the language', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tab-pet:locale', 'en'))
  await page.goto('/')
  await expect(page.locator('.adopt__name input')).toHaveValue('Mochi')
})

test('the game installs, and opens without a network', async ({ page, context }) => {
  await page.clock.install()
  await seedPet(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '콩이' })).toBeVisible()
  test.skip((await page.request.get('/_nuxt/@vite/client')).ok(), 'the dev server has no service worker')

  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!
    return await (await fetch(link.href)).json() as { icons: { src: string }[], start_url: string }
  })
  for (const { src } of manifest.icons) expect((await page.request.get(src)).status(), src).toBe(200)

  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller))
  // The second visit goes through the service worker, which keeps what it sees.
  await page.reload()
  await expect(page.locator('.world--live')).toBeVisible({ timeout: 30_000 })
  await context.setOffline(true)
  await page.goto(manifest.start_url)
  await expect(page.getByRole('heading', { name: '콩이' })).toBeVisible()
  await expect(page.locator('.care')).toHaveCount(4)
})

test('a friend raised elsewhere can move in on the first screen', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await page.getByRole('button', { name: '설정', exact: true }).click()
  await page.getByText('다른 브라우저로 옮기기').click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text } } })
  })
  await page.getByRole('button', { name: '백업 코드 복사' }).click()
  const code = await page.evaluate(() => (window as unknown as { copied: string }).copied)
  await page.evaluate(() => localStorage.removeItem('tab-pet:state'))
  await page.reload()

  await page.getByRole('button', { name: '키우던 친구가 있어요' }).click()
  const field = page.getByPlaceholder('백업 코드 붙여넣기')
  await field.fill('아무 말')
  await page.getByRole('button', { name: '이 친구 데려오기' }).click()
  await expect(page.getByText('코드가 맞지 않아요')).toBeVisible()
  await field.fill(code)
  await page.getByRole('button', { name: '이 친구 데려오기' }).click()
  await expect(page.getByRole('heading', { name: '콩이' })).toBeVisible()
})

test('a phone that can install the game is offered it once', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile-chrome', 'phones only')
  await seedPet(page)
  await page.goto('/')
  await expect(page.locator('.care')).toHaveCount(4)
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt'), {
      prompt: async () => {
        document.body.dataset.asked = 'yes'
        return { outcome: 'accepted' }
      },
    })
    window.dispatchEvent(event)
  })
  await page.getByRole('button', { name: '홈 화면에 추가' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-asked', 'yes')
  await expect(page.locator('.pin-tip')).toHaveCount(0)
})

test('the last stamp of a season event brings clothes that stay', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 1, 3, 10) })
  await seedPet(page, { seasonSeen: '', season: { key: 'seollal-2027', stamps: 4, lastStampOn: '2027-02-02', outfits: [] } })
  await page.goto('/')
  await expect(page.getByText('새해 복 많이 받아요!')).toBeVisible()
  await page.getByRole('button', { name: '도장판 보기' }).click()
  await expect(page.locator('.stamp--got')).toHaveCount(4)
  await expect(page.getByText('9일 남았어요')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.season-notice')).toHaveCount(0)

  await page.locator('.care').first().click()
  const card = page.getByRole('dialog', { name: '시즌 선물 도착!' })
  await expect(card).toBeVisible({ timeout: 15_000 })
  await expect(card.getByText('선물: 갓')).toBeVisible()
  await card.getByRole('button', { name: '좋아요' }).click()
  await page.reload()
  await page.getByRole('button', { name: '꾸미기', exact: true }).click()
  await page.getByRole('button', { name: '옷', exact: true }).click()
  await expect(page.getByRole('button', { name: '갓', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

const FRIENDS_ISLAND = '/island/rabbit?ref=share&pet=rabbit&island=9.flower-crown.yard-tent.season-blossom&with=14.dog-santa-hat.cat#by=%EB%AA%BD%EC%9D%B4'

test('a friend\'s island opens from a link, with one gift a day', async ({ page }) => {
  await seedPet(page)
  await page.goto(FRIENDS_ISLAND)
  await expect(page.getByRole('heading', { name: '몽이의 섬' })).toBeVisible()
  await expect(page.getByText('친구 3명이 함께 살아요.')).toBeVisible()
  await expect(page.getByText('방문 선물로 코인 20개를 받았어요.')).toBeVisible()
  // The name never stays in the address, where analytics could read it.
  expect(new URL(page.url()).hash).toBe('')
  expect(new URL(page.url()).pathname).toBe('/')
  await expect(page.locator('.care')).toHaveCount(0)

  await page.getByRole('button', { name: '우리 섬으로 가기' }).click()
  await expect(page.locator('.care')).toHaveCount(4)
  expect(page.url()).not.toContain('island=')
  expect(page.url()).not.toContain('with=')

  await page.goto(FRIENDS_ISLAND)
  await expect(page.getByRole('heading', { name: '몽이의 섬' })).toBeVisible()
  await expect(page.locator('.visit__gift')).toHaveCount(0)
})

test('someone without a friend can look around, then adopt', async ({ page }) => {
  await page.goto(FRIENDS_ISLAND)
  await expect(page.getByRole('heading', { name: '몽이의 섬' })).toBeVisible()
  await page.getByRole('button', { name: '나도 친구 데려오기' }).click()
  await expect(page.locator('.adopt__invite')).toBeVisible()
  await expect(page.locator('.adopt__face--active')).toHaveAttribute('aria-label', '토끼')
})

test('links from friends bring their own preview, without running the game', async ({ request }) => {
  const html = await (await request.get('/island/rabbit?ref=share&pet=rabbit&island=9')).text()
  expect(html).toMatch(/<meta property="og:image" content="[^"]*\/og\/island-rabbit\.jpg">/)
  expect(html).toContain('토끼네 섬에 놀러 오세요!')
  expect(html.match(/property="og:image"/g)).toHaveLength(1)
  expect((await request.get('/og/island-rabbit.jpg')).headers()['content-type']).toBe('image/jpeg')

  const home = await (await request.get('/')).text()
  expect(home).toMatch(/og:image" content="[^"]*\/og\.png"/)
})

test('the first minute leads from hello to the first thing on the island', async ({ page, isMobile }) => {
  await page.goto('/')
  // Phones have no tab to hide.
  await expect(page.getByText('회사에서도 쓸 건가요?')).toHaveCount(isMobile ? 0 : 1)
  await page.getByRole('button', { name: '같이 살기 시작' }).click()

  await expect(page.locator('.bubble')).toContainText('제 이름은 몽이!')
  await expect(page.locator('.touch-here')).toBeAttached()
  await page.locator('.plate__face').click()
  await expect(page.locator('.touch-here')).toHaveCount(0)
  await expect(page.locator('.care--feed.care--first')).toBeVisible()

  // Halfway there: a reload picks up where it was.
  await page.reload()
  await page.locator('.care--feed.care--first').click()
  await expect(page.getByText('집들이 선물이 왔어요!')).toBeVisible()
  await expect(page.locator('.notice')).toHaveCount(1)

  await page.getByRole('button', { name: '선물 열기' }).click()
  await expect(page.locator('.offer')).toContainText('소풍 돗자리')
  await page.locator('.offer__buy').click()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:state')!))
  expect(saved.island).toMatchObject({ coins: 0, placed: { garden: 'garden-picnic' } })
  expect(saved.welcome).toBeUndefined()

  // Today a promise, tomorrow the gift.
  await page.locator('.sheet__close').click()
  await expect(page.locator('.gift-notice')).toContainText('내일 오면 바람개비를 줄게요!')
  await page.getByRole('button', { name: '내일 만나요' }).click()
  await expect(page.locator('.gift-notice')).toHaveCount(0)

  // Then it asks to play, and a first round is all there is to choose from.
  await expect(page.locator('.bubble')).toContainText('이제 같이 놀래요?')
  await page.locator('.rail__item--first').click()
  await expect(page.locator('.snack__game')).toHaveCount(3)
  await page.getByRole('button', { name: '게임 그만하기' }).click()
  await expect(page.locator('.rail__item--first')).toHaveCount(0)
  await page.clock.setFixedTime(Date.now() + 26 * 3_600_000)
  await page.reload()
  await expect(page.locator('.gift-notice')).toContainText('약속한 선물이 도착했어요!')
  await page.getByRole('button', { name: '선물 열기' }).click()
  const { island, promise } = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:state')!))
  expect(island.placed).toEqual({ garden: 'garden-picnic', yard: 'yard-pinwheel' })
  expect(promise).toBeUndefined()
})

test('friends from before are not greeted like new ones', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await expect(page.locator('.bubble')).toBeVisible()
  await expect(page.locator('.bubble')).not.toContainText('제 이름은')
  await expect(page.locator('.touch-here, .care--first, .gift-notice')).toHaveCount(0)
})

test('the seventh day of care brings the swing', async ({ page }) => {
  await seedPet(page, { streak: 6 })
  await page.goto('/')
  await page.getByRole('button', { name: '오늘 목표' }).click()
  await expect(page.locator('.streak-gift')).toContainText('하루만 더 돌보면 선물: 그네')
  await page.locator('.sheet__close').click()

  await page.locator('.care--feed').click()
  const card = page.getByRole('dialog', { name: '7일 연속 함께했어요!' })
  await expect(card).toContainText('선물: 그네')
  await card.getByRole('button', { name: '좋아요' }).click()
  const { island, streak } = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:state')!))
  expect(island.placed.yard).toBe('yard-swing')
  expect(streak).toMatchObject({ current: 7, gifted: 7 })
})

test('the tab icon shows the friend, and keeps changing without a network', async ({ page, context }) => {
  await page.clock.install()
  await seedPet(page)
  await page.goto('/')
  const icon = () => page.evaluate(() => decodeURIComponent(document.querySelector<HTMLLinkElement>('link[data-tab-pet-icon]')?.href ?? ''))
  await expect.poll(icon).toContain('href="data:image/')
  const before = await icon()
  await expect(page.locator('.world--live')).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')
  await context.setOffline(true)
  await page.clock.fastForward('12:00:00')
  await expect.poll(async () => { const now = await icon(); return now !== before && now.includes('href="data:image/') }).toBe(true)
})

test('the speed check runs without touching the friend who lives here', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await expect(page.locator('.world--live')).toBeVisible({ timeout: 20_000 })
  await page.goto('/?check=speed')
  const before = await page.evaluate(() => localStorage.getItem('tab-pet:state'))
  await expect(page.getByRole('status')).toContainText('초 남음', { timeout: 30_000 })
  await expect(page.getByRole('listitem').first()).toContainText('초당', { timeout: 30_000 })
  expect(await page.evaluate(() => localStorage.getItem('tab-pet:state'))).toBe(before)
})

test('an ordinary visit tells once how smoothly it ran, and nothing about whose it was', async ({ page }) => {
  await seedPet(page)
  await page.addInitScript(() => {
    const kept: Record<string, unknown>[] = []
    Object.assign(window, { keptEvents: kept })
    window.addEventListener('tabpet:analytics', (event) => kept.push((event as CustomEvent).detail))
  })
  await page.goto('/')
  const measured = () => page.evaluate(() => (window as unknown as { keptEvents: Record<string, unknown>[] }).keptEvents.filter(({ event }) => event === 'tab_pet_speed_measured'))
  await expect.poll(async () => (await measured()).length, { timeout: 50_000 }).toBe(1)
  const [speed] = await measured()
  expect(Object.keys(speed!).sort()).toEqual(['device', 'event', 'fps', 'lighter', 'mates', 'moment', 'quality', 'slow_ms'])
  expect(speed).toMatchObject({ moment: 'start', mates: 0 })
  expect(speed!.fps).toBeGreaterThan(0)
})

test('a special day is kept in the album, with its date', async ({ page }) => {
  await seedPet(page, { streak: 6 })
  await page.goto('/')
  await expect(page.locator('.world--live')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: /밥 주기/ }).first().click()
  const card = page.getByRole('dialog', { name: /7일 연속/ })
  await expect(card).toContainText('추억 앨범에 남겼어요', { timeout: 15_000 })
  await card.getByRole('button', { name: '좋아요' }).click()
  await page.reload()
  await page.getByRole('button', { name: '성장', exact: true }).click()
  await page.getByRole('button', { name: '추억' }).click()
  const album = page.getByRole('list', { name: '추억' })
  // The same care, the third one, also shows what the friend is like.
  await expect(album.getByRole('listitem')).toHaveCount(3)
  await expect(album.getByRole('listitem').filter({ hasText: '성격을 알게 된 날' })).toHaveCount(1)
  const streak = album.getByRole('listitem').filter({ hasText: '7일 연속 함께한 날' })
  await expect(streak.locator('time')).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}$/)
})

test('a photo of the island is kept in the album until it is deleted', async ({ page }) => {
  test.setTimeout(90_000)
  await seedPet(page, { friends: [{ species: 'cat', name: '나비' }] })
  await page.goto('/')
  await expect(page.locator('.world--live')).toBeVisible({ timeout: 30_000 })
  const openAlbum = async () => {
    await page.getByRole('button', { name: '성장', exact: true }).click()
    await page.getByRole('button', { name: '추억' }).click()
  }
  await openAlbum()
  await page.getByRole('button', { name: '섬 사진 찍기' }).click()
  await page.getByRole('button', { name: '섬 전체' }).click()
  await page.getByRole('button', { name: '찍기', exact: true }).click()
  const photo = page.getByRole('dialog', { name: '섬 사진' })
  await expect(photo).toContainText('추억 앨범에 간직했어요', { timeout: 20_000 })
  const saved = page.waitForEvent('download')
  await photo.getByRole('button', { name: '저장하기' }).click()
  expect((await saved).suggestedFilename()).toBe('tab-pet-photo.jpg')
  // Escape puts the photograph away, not the camera.
  await page.keyboard.press('Escape')
  await expect(photo).toHaveCount(0)
  await page.getByRole('button', { name: '사진 그만 찍기' }).click()

  await page.reload()
  await openAlbum()
  await page.getByRole('button', { name: /에 찍은 사진 보기/ }).click()
  await photo.getByRole('button', { name: '사진 지우기' }).click()
  await photo.getByRole('button', { name: '사진 지우기' }).click()
  await expect(photo).toHaveCount(0)
  await expect(page.getByRole('button', { name: /에 찍은 사진 보기/ })).toHaveCount(0)
})

test('the copying game listens to the answer and keeps its own record', async ({ page }) => {
  test.setTimeout(120_000)
  await seedPet(page, { friends: [{ species: 'cat', name: '나비' }] })
  await page.addInitScript(() => localStorage.setItem('tab-pet:snack-catch', JSON.stringify({ best: 310 })))
  await page.goto('/?ref=share&pet=cat&challenge=s42.900#by=%EB%AA%BD%EC%9D%B4')
  const card = page.getByRole('dialog', { name: '순서 외우기' })
  await expect(card).toContainText('순서 외우기 900점', { timeout: 20_000 })
  await page.locator('.snack__main').click()
  await expect(page.getByRole('img', { name: '남은 기회 3' })).toBeVisible()

  // The first song of seed 42, once with the keys and once by tapping the singers.
  const tune = planTune(42)
  await expect(page.getByText('따라 눌러요!')).toBeVisible({ timeout: 30_000 })
  for (const singer of tune.slice(0, 3)) await page.keyboard.press(String(singer + 1))
  await expect(page.getByTestId('score')).toHaveText('30')
  await expect(page.getByText('잘 들어봐요')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('따라 눌러요!')).toBeVisible({ timeout: 30_000 })
  const { width, height } = page.viewportSize()!
  // How far apart the singers are depends on whichever side of the screen is the tight one.
  const gap = 1.14 * Math.min(width / 4.8, (height - 80) / 4.4)
  for (const singer of tune.slice(0, 4)) await page.locator('.world__canvas').dispatchEvent('pointerdown', { clientX: width / 2 + (singer - 1.5) * gap, clientY: height / 2 })
  await expect(page.getByTestId('score')).toHaveText('75')

  // Then three wrong answers.
  const result = page.getByTestId('final-score')
  while (!(await result.isVisible())) {
    await page.keyboard.press(String(((tune[0]! + 1) % 4) + 1))
    await page.waitForTimeout(300)
  }
  await expect(result).toHaveText('75점')
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:snack-catch')!))
  expect(record).toMatchObject({ best: 310, songBest: 75, last: 'song' })
})

test('the round of the week keeps its own best and can be tried again', async ({ page }) => {
  test.setTimeout(150_000)
  await seedPet(page)
  // A star is close: only the last few points are missing.
  const { key, goals } = getWeeklyChallenge()
  await page.addInitScript((week) => {
    if (!localStorage.getItem('tab-pet:snack-catch')) localStorage.setItem('tab-pet:snack-catch', JSON.stringify({ best: 310, week }))
  }, { key, best: goals[0]! })
  await page.goto('/')
  await page.locator('.rail__item--game').click()
  const weekly = page.getByRole('button', { name: /^이번 주 도전/ })
  await expect(weekly).toContainText(/남음|오늘까지/)
  await expect(weekly.getByRole('img', { name: '별 3개 중 1개' })).toBeVisible()
  await weekly.click()
  await expect(weekly).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.snack__card')).toContainText(goals.join(' · '))
  await page.locator('.snack__main').click()
  await expect(page.locator('.snack__rival')).toContainText('다음 별')

  // Whichever game it is this week, these keys bring it to its end.
  const result = page.getByTestId('final-score')
  while (!(await result.isVisible())) {
    await page.keyboard.press('Space')
    await page.keyboard.press('1')
    await page.waitForTimeout(400)
  }
  await expect(page.locator('.snack__card').getByRole('img', { name: /별 3개 중 [123]개/ })).toBeVisible()
  await expect(page.locator('.snack__card')).toContainText('이번 주 최고')
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('tab-pet:snack-catch')!))
  expect(record.week.key).toBe(key)
  expect(record.week.best).toBeGreaterThanOrEqual(goals[0]!)
  await page.getByRole('button', { name: '다시 도전' }).click()
  await expect(page.locator('.snack__rival')).toContainText('다음 별')
})

test('the tab says what this is to newcomers, and never gives a work tab away', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.adopt')).toBeVisible()
  expect(await page.title()).toMatch(/^Tab Pet · /)

  await seedPet(page)
  await page.addInitScript(() => {
    const titles = new Set<string>()
    Object.assign(window, { titles })
    // Skips the one that comes with the page: the very next line of it is changed at once.
    document.addEventListener('DOMContentLoaded', () => {
      const note = () => titles.add(document.title)
      note()
      new MutationObserver(note).observe(document.head, { childList: true, subtree: true, characterData: true })
    })
  })
  await page.goto('/?again')
  await expect(page.locator('.dock')).toBeVisible()
  await page.waitForTimeout(1000)
  expect(await page.evaluate(() => [...(window as unknown as { titles: Set<string> }).titles])).toEqual(['프로젝트 대시보드'])
})

test('feedback can be written in the settings and taken along without a mail app', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await seedPet(page)
  await page.goto('/')
  await page.getByRole('button', { name: '설정', exact: true }).click()
  const card = page.locator('.feedback')
  await expect(card.getByRole('button', { name: '메일로 보내기' })).toBeDisabled()
  await card.getByRole('textbox').fill('줄넘기가 너무 빨라요')
  await card.getByRole('button', { name: '글 복사하기' }).click()
  await expect(card.getByRole('status')).toContainText('@')
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  expect(copied).toMatch(/^줄넘기가 너무 빨라요\s+\(\d+×\d+, ko, /)
  expect(copied).not.toContain('콩이')

  // Where no mail app answers, the card says what to do instead and the words stay.
  await card.getByRole('button', { name: '메일로 보내기' }).click()
  await expect(card.getByRole('status')).toContainText('글 복사하기')
  await expect(card.getByRole('textbox')).toHaveValue('줄넘기가 너무 빨라요')
})
