import { randomUUID } from 'node:crypto'
import { expect, type BrowserContext, type Page } from '@playwright/test'
import { CONSENT_VERSION } from '../src/lib/consent'
import { sampleState, type OrbyState } from '../src/lib/sample-data'

const ORIGIN = 'http://localhost:3200'
export const PASSWORD = 'only-for-tests-1'
export const newEmail = () => `${randomUUID()}@example.test`
// Sign-ups are limited per address, so each test comes from its own.
export const someAddress = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`

export const json = (extra: Record<string, string> = {}) => ({ 'Content-Type': 'application/json', Origin: ORIGIN, ...extra })

// A new account holding the sample data, signed in, with the setup already behind it.
export async function signUp(context: BrowserContext, state: OrbyState = sampleState()) {
  const headers = json({ 'x-forwarded-for': someAddress() })
  const made = await context.request.post('/api/auth/sign-up/email', {
    headers,
    data: { email: newEmail(), password: PASSWORD, name: 'Asha Rao' },
  })
  expect(made.status(), 'sign up').toBe(200)
  await context.request.post('/api/account', { headers, data: { action: 'consent', version: CONSENT_VERSION } })
  const saved = await context.request.put('/api/state', { headers: json({ 'X-Orby-Revision': '0' }), data: JSON.stringify(state) })
  expect(saved.status(), 'first save').toBe(200)
}

export const account = async (context: BrowserContext): Promise<{ state: OrbyState; revision: number }> =>
  (await context.request.get('/api/state')).json()

// Opens a page and waits for the opening animation to leave.
export async function open(page: Page, path: string) {
  await page.goto(path)
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 20_000 })
}
