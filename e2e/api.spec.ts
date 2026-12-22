import { expect, test } from '@playwright/test'
import { sampleState } from '../src/lib/sample-data'
import { account, json, signUp } from './person'

// The server's promises, with no page involved, so one browser is enough.
test.skip(({ browserName }) => browserName !== 'chromium')

test('nobody signed out gets any data', async ({ request }) => {
  for (const path of ['/api/state', '/api/account', '/api/leaderboard', '/api/trail', '/api/shared-goals', '/api/groww', '/api/reminders'])
    expect((await request.get(path)).status(), path).toBe(401)
})

test('two devices never overwrite each other, and a save sent twice counts once', async ({ context }) => {
  await signUp(context)
  const save = (name: string, revision: number) =>
    context.request.put('/api/state', {
      headers: json({ 'X-Orby-Revision': String(revision) }),
      data: JSON.stringify({ ...sampleState(), profile: { name } }),
    })
  const both = await Promise.all([save('Phone', 1), save('Laptop', 1)])
  expect(both.map(r => r.status()).sort()).toEqual([200, 409])
  expect((await save('Again', 2)).status()).toBe(200)
  const again = await save('Again', 2)
  expect([again.status(), (await again.json()).revision]).toEqual([200, 3])
  expect((await account(context)).state.profile.name).toBe('Again')
})

test('broken input is refused, never a server error', async ({ context }) => {
  await signUp(context)
  const put = (data: string, revision = '1') => context.request.put('/api/state', { headers: json({ 'X-Orby-Revision': revision }), data })
  for (const body of ['{', '[]', 'null', '{"version":1}']) expect((await put(body)).status(), body).toBe(400)
  expect((await put(JSON.stringify(sampleState()), '1e300')).status()).toBe(428)
  for (const [path, body] of [
    ['/api/trail', { action: 'finish', day: '9999-99-99', path: [1, 2] }],
    ['/api/shared-goals', { action: 'create', name: 'Goa', target: 100, due: '2027-02-31' }],
    ['/api/shared-goals', { action: 'move', id: '\0', amount: 5 }],
    ['/api/account', { action: 'nope' }],
  ] as const)
    expect((await context.request.post(path, { headers: json(), data: body })).status(), path).toBe(400)
})

test('one person never sees another’s account', async ({ browser }) => {
  const [a, b] = await Promise.all([browser.newContext(), browser.newContext()])
  await signUp(a, { ...sampleState(), profile: { name: 'First' } })
  await signUp(b, { ...sampleState(), profile: { name: 'Second' } })
  expect([(await account(a)).state.profile.name, (await account(b)).state.profile.name]).toEqual(['First', 'Second'])
})
