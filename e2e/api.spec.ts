import { expect, test, type BrowserContext } from '@playwright/test'
import { Client } from 'pg'
import { sampleState, type OrbyState } from '../src/lib/sample-data'
import { makePatch } from '../src/lib/state-patch'
import { DATABASE_URL } from './database'
import { account, json, newEmail, PASSWORD, signUp, someAddress } from './person'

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

const picture = (c: string) => `data:image/png;base64,${c.repeat(400)}`
// What the app sends: only the difference between two copies.
const sendChange = (context: BrowserContext, from: OrbyState, to: OrbyState, revision: number, save: string) =>
  context.request.put('/api/state', {
    headers: json({ 'X-Orby-Revision': String(revision), 'X-Orby-Save': save }),
    data: JSON.stringify(makePatch(from, to)),
  })
async function query(sql: string, values: unknown[]) {
  const db = new Client({ connectionString: DATABASE_URL })
  await db.connect()
  try {
    return (await db.query(sql, values)).rows
  } finally {
    await db.end()
  }
}
const userId = async (context: BrowserContext) => (await (await context.request.get('/api/auth/get-session')).json()).user.id as string
const kept = async (id: string) =>
  (
    await query(
      `select s."state" ? 'txns' as "whole", s."state"::text like '%data:image%' as "inline",
         (select count(*)::int from "orby_txn" where "userId" = $1) as "txns",
         (select count(*)::int from "orby_photo" where "userId" = $1) as "photos" from "orby_state" s where "userId" = $1`,
      [id],
    )
  )[0]

test('a change is saved on its own, counts once, and never hides one from another device', async ({ context }) => {
  await signUp(context)
  const a = (await account(context)).state
  const b = { ...a, txns: [...a.txns.slice(1), { ...a.txns[0], id: 'mine', amount: 777 }], payday: 9 }
  expect((await sendChange(context, a, b, 1, 'one')).status()).toBe(200)
  expect((await account(context)).state).toEqual(b)
  // Sent again, because the answer was lost.
  const again = await sendChange(context, a, b, 1, 'one')
  expect([again.status(), (await again.json()).revision]).toEqual([200, 2])
  // The same change from another device that has not seen this one is still a clash, and gets the newer copy.
  const other = await sendChange(context, a, b, 1, 'two')
  expect(other.status()).toBe(409)
  expect((await other.json()).state).toEqual(b)
  // Nothing that breaks the data gets in as a change.
  for (const patch of [
    { patch: { payday: 99 }, put: [], drop: [] },
    { patch: { accounts: null }, put: [], drop: [] },
    { patch: {}, put: [{ id: 'x' }], drop: [] },
  ])
    expect((await context.request.put('/api/state', { headers: json({ 'X-Orby-Revision': '2' }), data: patch })).status()).toBe(400)
  expect(await account(context)).toEqual({ state: b, revision: 2 })
  expect(await (await context.request.get('/api/state?since=2')).json()).toEqual({ revision: 2 })
})

test('pictures are kept once and go when they are taken down', async ({ context }) => {
  const start: OrbyState = { ...sampleState(), profile: { name: 'Asha', photo: picture('A') } }
  await signUp(context, start)
  const id = await userId(context)
  const a = (await account(context)).state
  expect(a.profile.photo).toBe(picture('A'))
  const pics = [
    { id: '1', text: 'Goa', src: picture('B') },
    { id: '2', text: '', src: picture('A') },
  ]
  const b: OrbyState = { ...a, orbit: { days: {}, habits: [], since: [], ideas: [], pics } as unknown as OrbyState['orbit'] }
  expect((await sendChange(context, a, b, 1, 'b')).status()).toBe(200)
  expect((await account(context)).state).toEqual(b)
  expect(await kept(id)).toEqual({ whole: false, inline: false, txns: a.txns.length, photos: 2 })
  const c: OrbyState = { ...b, profile: { name: 'Asha' }, orbit: { ...b.orbit!, pics: [pics[0]] } }
  expect((await sendChange(context, b, c, 2, 'c')).status()).toBe(200)
  expect((await account(context)).state).toEqual(c)
  expect((await kept(id)).photos).toBe(1)
})

test('an account saved before, or by an older release, stays whole and moves over on its next save', async ({ context }) => {
  await signUp(context)
  const id = await userId(context)
  const old: OrbyState = { ...(await account(context)).state, profile: { name: 'Old', photo: picture('C') } }
  old.txns = old.txns.slice(3)
  // As an older release writes it: everything in one record, whatever the other tables hold.
  await query(`update "orby_state" set "state" = $2, "revision" = 5 where "userId" = $1`, [id, JSON.stringify(old)])
  expect(await account(context)).toEqual({ state: old, revision: 5 })
  const next = { ...old, payday: 12 }
  expect((await sendChange(context, old, next, 5, 'n')).status()).toBe(200)
  expect((await account(context)).state).toEqual(next)
  expect(await kept(id)).toEqual({ whole: false, inline: false, txns: old.txns.length, photos: 1 })
})

test('one account is limited to 240 requests a minute, and nobody else is slowed', async ({ context, browser }) => {
  await signUp(context)
  const codes: number[] = []
  for (let i = 0; i < 25; i++)
    codes.push(...(await Promise.all(Array.from({ length: 10 }, async () => (await context.request.get('/api/account')).status()))))
  // Signing up already used a few.
  expect(codes.filter(c => c === 200).length).toBeGreaterThan(230)
  expect(new Set(codes)).toEqual(new Set([200, 429]))
  const refused = await context.request.put('/api/state', { headers: json({ 'X-Orby-Revision': '1' }), data: '{}' })
  expect([refused.status(), refused.headers()['retry-after']]).toEqual([429, '60'])
  const other = await browser.newContext()
  await signUp(other)
  await other.close()
})

test('guessing one password from many addresses is stopped', async ({ request }) => {
  const email = newEmail()
  const post = (path: string, data: object) =>
    request.post(`/api/auth/${path}`, { headers: json({ 'x-forwarded-for': someAddress() }), data })
  expect((await post('sign-up/email', { email, password: PASSWORD, name: 'Asha Rao' })).status()).toBe(200)
  const tries = await Promise.all(Array.from({ length: 20 }, () => post('sign-in/email', { email, password: 'not-the-password' })))
  expect(tries.map(r => r.status())).toEqual(Array(20).fill(401))
  // Written another way it is still the same account, and even the right password now waits.
  expect((await post('sign-in/email', { email: email.toUpperCase(), password: PASSWORD })).status()).toBe(429)
  expect((await post('sign-in/email', { email: newEmail(), password: PASSWORD })).status()).toBe(401)
})
