import { defineConfig, devices } from '@playwright/test'
import { DATABASE_URL } from './e2e/database'

// Browser tests against the real build and a real Postgres. Never .env.local's database: only E2E_DATABASE_URL or a
// local one, and e2e/database.ts refuses any other machine.
const URL = 'http://localhost:3200'

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/database.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'iphone', use: devices['iPhone 14'] },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } } },
  ],
  webServer: {
    command: 'npx next start -p 3200',
    url: `${URL}/sign-in`,
    env: { DATABASE_URL, BETTER_AUTH_URL: URL, BETTER_AUTH_SECRET: 'only-for-browser-tests-on-this-machine', CRON_SECRET: 'e2e' },
  },
})
