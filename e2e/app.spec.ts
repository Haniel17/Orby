import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { Client } from 'pg'
import { DATABASE_URL } from './database'
import { account, json, newEmail, open, PASSWORD, signUp, someAddress } from './person'

test('someone new creates an account and is asked how they want Orby', async ({ page, context }) => {
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': someAddress() })
  await page.goto('/home')
  await expect(page).toHaveURL(/sign-in/)
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Your name').fill('Asha Rao')
  await page.getByLabel('Email').fill(newEmail())
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('#setup-title')).toBeVisible({ timeout: 20_000 })
})

for (const kind of ['expense', 'income'] as const)
  test(`add ${kind} from Home reaches the account`, async ({ page, context }) => {
    await signUp(context)
    const before = (await account(context)).state.txns.length
    await open(page, '/home')
    await page
      .getByRole('link', { name: `Add ${kind}` })
      .filter({ visible: true })
      .click()
    const sheet = page.locator('dialog[open]')
    await sheet.locator('input[inputmode=decimal]').first().fill('123.45')
    await sheet.locator('button[type=submit]').click()
    await expect.poll(async () => (await account(context)).state.txns.length).toBe(before + 1)
    expect((await account(context)).state.txns.find(t => t.amount === 12345)?.type).toBe(kind)
  })

test('a change made while the server is down is saved once it is back', async ({ page, context }) => {
  await signUp(context)
  await open(page, '/tasks')
  let down = true
  await page.route('**/api/state', r => (down && r.request().method() === 'PUT' ? r.fulfill({ status: 500, body: '{}' }) : r.continue()))
  const box = page.getByPlaceholder('Write a task…')
  await box.fill('During an outage')
  await box.press('Enter')
  await expect(page.getByText('not yet in your account')).toBeVisible()
  down = false
  await expect(page.getByText('not yet in your account')).toBeHidden({ timeout: 15_000 })
  expect((await account(context)).state.tasks.map(t => t.title)).toContain('During an outage')
})

test('a save whose answer is lost is not doubled, and what follows it still arrives', async ({ page, context }) => {
  await signUp(context)
  await open(page, '/tasks')
  const sent: number[] = []
  await page.route('**/api/state', async r => {
    if (r.request().method() !== 'PUT') return r.continue()
    sent.push(r.request().postData()!.length)
    if (sent.length > 1) return r.continue()
    await r.fetch() // the account gets it, this device never hears back
    await r.abort()
  })
  const box = page.getByPlaceholder('Write a task…')
  for (const title of ['First', 'Second']) {
    await box.fill(title)
    await box.press('Enter')
    if (title === 'First') await expect(page.getByText('not yet in your account')).toBeVisible()
  }
  await expect(page.getByText('not yet in your account')).toBeHidden({ timeout: 15_000 })
  await expect.poll(async () => (await account(context)).state.tasks.filter(t => ['First', 'Second'].includes(t.title)).length).toBe(2)
  await expect(page.getByText('another device')).toHaveCount(0)
  // Only what changed was sent, never the whole account.
  expect(Math.max(...sent)).toBeLessThan(JSON.stringify((await account(context)).state).length / 2)
})

test('a theme is picked from the sheet in Settings and kept', async ({ page, context }) => {
  await signUp(context)
  await open(page, '/menu')
  await page.getByRole('button', { name: 'All themes' }).click()
  await page.getByRole('radio', { name: 'Sky' }).click()
  await expect.poll(async () => (await account(context)).state.theme).toBe('sky')
})

test('a forgotten password: the emailed link sets a new one, once, and signs out everywhere', async ({ page, context, browser }) => {
  await signUp(context)
  const { user } = await (await context.request.get('/api/auth/get-session')).json()
  const headers = json({ 'x-forwarded-for': someAddress() })
  const signIn = (password: string) => page.request.post('/api/auth/sign-in/email', { headers, data: { email: user.email, password } })

  const fresh = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': someAddress() } })
  const other = await fresh.newPage()
  await other.goto('/sign-in')
  await other.getByRole('link', { name: 'Forgot password?' }).click()
  await expect(other).toHaveURL(/reset-password/) // the sign-in page has an Email box too
  await other.getByLabel('Email').fill(user.email)
  await other.getByRole('button', { name: 'Email me a link' }).click()
  // The test server has no email set up, and says so rather than promise a link.
  await expect(other.locator('form [role=alert]')).toContainText('can’t send emails yet')

  // The link as the email carries it.
  const code = randomUUID()
  const db = new Client(DATABASE_URL)
  await db.connect()
  await db.query(`insert into "verification" ("id", "identifier", "value", "expiresAt") values ($1, $2, $3, now() + interval '1 hour')`, [
    code,
    `reset-password:${code}`,
    user.id,
  ])
  await db.end()
  await other.goto(`/reset-password#${code}`)
  await expect(other.getByRole('heading', { name: 'Choose a new password' })).toBeVisible()
  await expect(other).toHaveURL(/\/reset-password$/)
  await other.getByLabel('Password', { exact: true }).fill('a-new-password-2')
  await other.getByRole('button', { name: 'Save new password' }).click()
  await expect(other.getByRole('status')).toHaveText('Password changed. Sign in with your new one.')

  const sessions = await context.request.get('/api/auth/get-session?disableCookieCache=true')
  expect(await sessions.json()).toBeNull()
  expect((await signIn(PASSWORD)).status()).toBe(401)
  expect((await signIn('a-new-password-2')).status()).toBe(200)

  await other.goto(`/reset-password#${code}`)
  await other.getByLabel('Password', { exact: true }).fill('a-third-password')
  await other.getByRole('button', { name: 'Save new password' }).click()
  await expect(other.locator('form [role=alert]')).toContainText('expired or was already used')
  await fresh.close()
})

test('the side rail has four tabs and Menu, which leads to every module', async ({ page, context }) => {
  test.skip(test.info().project.name !== 'laptop', 'phones have the bottom bar')
  await signUp(context)
  await open(page, '/home')
  const rail = page.getByRole('navigation', { name: 'Main' })
  await expect(rail.getByRole('listitem')).toHaveText(['Home', 'Finance', 'Planner', 'Investments', 'Menu'])
  const menu = rail.getByRole('link', { name: 'Menu' })
  for (const [label, path] of [
    ['Orbit', '/orbit'],
    ['Tasks', '/tasks'],
    ['Fitness', '/fitness'],
    ['Wishlist', '/wishlist'],
    ['Trail', '/play'],
    ['Leaderboard', '/leaderboard'],
    ['Budgets', '/finance/budgets'],
    ['Settings', '/menu'],
  ]) {
    await menu.click()
    await expect(page).toHaveURL(/\/modules$/)
    await expect(menu).toHaveAttribute('aria-current', 'page')
    await page.getByRole('main').getByRole('link', { name: label }).first().click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
    if (!path.startsWith('/finance')) await expect(menu).toHaveAttribute('aria-current', 'true')
  }
})

const PAGES = [
  ...[
    'home',
    'orbit',
    'planner',
    'tasks',
    'fitness',
    'wishlist',
    'investments',
    'leaderboard',
    'play',
    'profile',
    'menu',
    'modules',
    'finance',
  ],
  ...['transactions', 'analytics', 'accounts', 'bills', 'budgets', 'debts', 'deposits', 'goals', 'split', 'subscriptions'].map(
    p => `finance/${p}`,
  ),
]
test('every page opens with no errors and nothing off the side', async ({ page, context }) => {
  test.setTimeout(150_000)
  await signUp(context)
  const problems: string[] = []
  page.on('pageerror', e => problems.push(`${page.url()} ${e.message}`))
  page.on('response', r => r.status() >= 500 && problems.push(`${r.status()} ${r.url()}`))
  for (const path of PAGES) {
    await open(page, `/${path}`)
    await expect(page.locator('main h1, main h2').first(), path).toBeVisible()
    if (await page.getByText(/something went wrong/i).count()) problems.push(`${path} shows the error screen`)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (over > 1) problems.push(`${path} is ${over}px too wide`)
  }
  expect(problems).toEqual([])
})
