import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  // CI has no graphics card, so the 3D world is drawn by the processor.
  timeout: 60_000,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'] },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // CI plays the built game, which is what people get (the service worker is only there).
        command: process.env.CI
          ? 'npm run build && HOST=127.0.0.1 PORT=3000 node .output/server/index.mjs'
          : 'npm run dev -- --host 127.0.0.1 --port 3000',
        url: baseURL,
        timeout: 240_000,
        reuseExistingServer: !process.env.CI,
      },
})
