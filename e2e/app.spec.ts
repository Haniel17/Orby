import { expect, test } from '@playwright/test'
import { account, newEmail, open, PASSWORD, signUp, someAddress } from './person'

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
