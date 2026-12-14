import { auth, db } from '@/lib/auth'
import { isOwner, sign, toAdminUser, verify } from '@/lib/admin'
import { NO_STORE, cookieHeader, ensurePasskeyTable, passkeyStep, passkeys, readCookie, site } from '@/lib/passkey'

// The owner's admin page (components/admin-screen.tsx). Anyone else gets 404, as if it did not exist. Even the owner
// sees people only after Face ID / Touch ID: a passkey on their device (the same one the app lock uses), checked
// here, earns a 10-minute unlock of its own.

const UNLOCK_MS = 10 * 60_000
const UNLOCK = 'orby_admin'
const CHALLENGE = 'orby_admin_challenge'
const PATH = '/api/admin'

// The trail table is read by the people query below; created on first use, like api/trail does.
let ready: Promise<unknown> | null = null
function ensureTables() {
  ready ??= Promise.all([
    ensurePasskeyTable(),
    db.query(
      `create table if not exists "orby_trail" (
        "userId" text not null references "user" ("id") on delete cascade,
        "day" date not null,
        "startedAt" timestamptz not null default now(),
        "ms" integer,
        primary key ("userId", "day"))`,
    ),
  ]).catch(e => {
    ready = null
    throw e
  })
  return ready
}

const notFound = () => Response.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE })

async function owner(request: Request) {
  const secret = process.env.BETTER_AUTH_SECRET
  const session = await auth.api.getSession({ headers: request.headers })
  return secret && session && isOwner(session.user.email) ? { user: session.user, secret } : null
}

// Counts of what each person has set up, read inside the database: amounts, notes and names of things never leave it.
const USERS = `
  select u."id", u."name", u."email", u."emailVerified", u."createdAt",
    (select max(s."updatedAt") from "session" s where s."userId" = u."id") as "lastSeen",
    (select count(*) from "session" s where s."userId" = u."id" and s."expiresAt" > now()) as "sessions",
    (select array_agg(distinct x."userAgent") from (select s."userAgent" from "session" s where s."userId" = u."id"
      order by s."updatedAt" desc limit 10) x) as "agents",
    (select array_agg(distinct a."providerId") from "account" a where a."userId" = u."id") as "providers",
    o."revision", o."updatedAt" as "savedAt", pg_column_size(o."state") as "bytes",
    o."state"->'modules' as "modules", o."state"->>'theme' as "theme",
    jsonb_array_length(coalesce(o."state"->'accounts', '[]')) as "accounts",
    jsonb_array_length(coalesce(o."state"->'txns', '[]')) as "txns",
    jsonb_array_length(coalesce(o."state"->'commitments', '[]')) as "commitments",
    jsonb_array_length(coalesce(o."state"->'debts', '[]')) as "debts",
    jsonb_array_length(coalesce(o."state"->'holdings', '[]')) as "holdings",
    jsonb_array_length(coalesce(o."state"->'fds', '[]')) as "fds",
    jsonb_array_length(coalesce(o."state"->'goals', '[]')) as "goals",
    jsonb_array_length(coalesce(o."state"->'tasks', '[]')) as "tasks",
    jsonb_array_length(coalesce(o."state"->'planner', '[]')) as "planner",
    (select count(*) from "orby_trail" t where t."userId" = u."id") as "trailPlayed",
    (select count(*) from "orby_trail" t where t."userId" = u."id" and t."ms" is not null) as "trailSolved"
  from "user" u left join "orby_state" o on o."userId" = u."id"
  order by u."createdAt" desc
  limit 1000`

// Locked: whether a passkey is set up yet. Unlocked: everyone who has signed up.
export async function GET(request: Request) {
  const me = await owner(request)
  if (!me) return notFound()
  if (!verify(readCookie(request, UNLOCK), 'unlock', me.user.id, me.secret)) {
    const keys = await passkeys(me.user.id, site(request).rpID)
    return Response.json({ unlocked: false, hasPasskey: keys.length > 0 }, { headers: NO_STORE })
  }
  await ensureTables()
  const { rows } = await db.query(USERS)
  const now = Date.now()
  return Response.json({ unlocked: true, me: me.user.id, users: rows.map(r => toAdminUser(r, now)) }, { headers: NO_STORE })
}

// The passkey steps (lib/passkey.ts): setting one up only while none exists for this site (the app lock normally has
// made one already), or unlocking; and `lock` to end the unlock early.
export async function POST(request: Request) {
  const me = await owner(request)
  if (!me) return notFound()
  const body = (await request.json().catch(() => null)) as { action?: string; response?: unknown } | null
  if (body?.action === 'lock')
    return Response.json(
      { ok: true },
      { headers: [...Object.entries(NO_STORE), ['Set-Cookie', cookieHeader(request, UNLOCK, '', 0, PATH)]] },
    )
  const step = await passkeyStep(request, me, body, {
    canRegister: count => count === 0,
    registerRefusal: 'Face ID / Touch ID is already set up here.',
    challenge: CHALLENGE,
    path: PATH,
    unlocked: () =>
      Response.json(
        { ok: true },
        {
          headers: [
            ...Object.entries(NO_STORE),
            [
              'Set-Cookie',
              cookieHeader(request, UNLOCK, sign({ u: me.user.id, k: 'unlock', e: Date.now() + UNLOCK_MS }, me.secret), UNLOCK_MS, PATH),
            ],
            ['Set-Cookie', cookieHeader(request, CHALLENGE, '', 0, PATH)],
          ],
        },
      ),
  })
  return step ?? Response.json({ error: 'Unknown step.' }, { status: 400, headers: NO_STORE })
}
