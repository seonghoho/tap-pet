import { expect, test, type Page } from '@playwright/test'
import { seedPet } from './seed'

// Layout rules, checked as positions instead of screenshots: the 3D scene never renders
// the same pixels twice, and these are the things that must not break.

async function boxes(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect()

      return { left, right, top, bottom }
    }),
  )
}

const VIEWPORTS = {
  'chromium-desktop': [[1280, 720], [900, 640]],
  'mobile-chrome': [[412, 839], [375, 667], [320, 640]],
} as const

const sizes = () => VIEWPORTS[test.info().project.name as keyof typeof VIEWPORTS]

test('home fits on one screen: nothing scrolls and nothing overlaps', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await expect(page.locator('.care')).toHaveCount(4)

  for (const [width, height] of sizes()) {
    await page.setViewportSize({ width, height })
    const overflow = await page.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      document.documentElement.scrollHeight - innerHeight,
    ])
    expect(overflow[0], `${width}px wide`).toBeLessThanOrEqual(1)
    expect(overflow[1], `${width}x${height}`).toBeLessThanOrEqual(1)

    const buttons = [...await boxes(page, '.care'), ...await boxes(page, '.rail__item'), ...await boxes(page, '.plate'), ...await boxes(page, '.purse')]
    for (const [index, a] of buttons.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(0)
      expect(a.right).toBeLessThanOrEqual(width)
      expect(a.bottom).toBeLessThanOrEqual(height)
      for (const b of buttons.slice(index + 1)) {
        const overlaps = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
        expect(overlaps, `controls overlap at ${width}x${height}`).toBe(false)
      }
    }
  }
})

test('care buttons are one row of thumb-sized targets', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')
  await expect(page.locator('.care')).toHaveCount(4)
  const row = await boxes(page, '.care')

  expect(new Set(row.map((box) => Math.round(box.top))).size).toBe(1)
  for (const box of row) {
    expect(box.right - box.left).toBeGreaterThanOrEqual(44)
    expect(box.bottom - box.top).toBeGreaterThanOrEqual(44)
  }
})

test('adoption keeps the start button reachable without sideways scrolling', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tab-pet:locale', 'ko'))
  await page.goto('/')
  const start = page.getByRole('button', { name: '같이 살기 시작' })

  for (const [width, height] of sizes()) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    await start.scrollIntoViewIfNeeded()
    await expect(start).toBeInViewport({ ratio: 1 })
  }
})

test('every sheet opens inside the screen and closes again', async ({ page }) => {
  await seedPet(page)
  await page.goto('/')

  for (const name of ['오늘 목표', '성장', '꾸미기', '설정']) {
    await page.getByRole('button', { name, exact: true }).click()
    const sheet = page.getByRole('dialog', { name })
    await expect(sheet).toBeInViewport({ ratio: 0.99 })
    const inner = await sheet.evaluate((node) => node.scrollWidth - node.clientWidth)
    expect(inner, name).toBeLessThanOrEqual(1)
    await sheet.locator('.sheet__close').click()
    await expect(sheet).toHaveCount(0)
  }
})
