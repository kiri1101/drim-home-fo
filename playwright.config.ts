import { defineConfig, devices } from '@playwright/test'

const PORT = 3123

/**
 * Browser tests run against the PRODUCTION build (`npm run build` first): the
 * security headers, the CSP and the extracted CSS only exist there.
 */
export default defineConfig({
  testDir: 'test/browser',
  globalSetup: './test/browser/global-setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  // Assertions wait on live round trips (browser → Nuxt → Laravel), which can
  // pass 5 s under the suite's own parallel load; a passing one returns at once (#52).
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Africa/Douala',
  },
  projects: [
    {
      name: 'chromium',
      // MapLibre needs WebGL; headless Chromium provides it through SwiftShader.
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
    },
  ],
  webServer: {
    command: 'node .output/server/index.mjs',
    url: `http://localhost:${PORT}`,
    // A production build refuses to start without a session secret and its own origin
    // (server/plugins/required-config.ts). CI supplies the secret; any other is test-only.
    env: {
      PORT: String(PORT),
      NUXT_SESSION_PASSWORD: process.env.NUXT_SESSION_PASSWORD || 'browser-tests-only-session-secret-not-for-production',
      NUXT_SITE_ORIGIN: `http://localhost:${PORT}`,
    },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
