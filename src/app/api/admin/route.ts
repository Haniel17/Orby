import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { auth, db } from '@/lib/auth'
import { isOwner, sign, toAdminUser, verify } from '@/lib/admin'

// The owner's admin page (components/admin-screen.tsx). Anyone else gets 404, as if it did not exist. Even the owner
// sees people only after Face ID / Touch ID: a passkey on their device, checked here, earns a 10-minute unlock.

const NO_STORE = { 'Cache-Control': 'no-store' }
const UNLOCK_MS = 10 * 60_000
const CHALLENGE_MS = 5 * 60_000
const UNLOCK = 'orby_admin'
const CHALLENGE = 'orby_admin_challenge'

// Created on first use, like orby_trail; also in db/schema.sql.
let ready: Promise<unknown> | null = null
function ensureTables() {
  ready ??= db
    .query(
      `create table if not exists "orby_admin_passkey" (
        "id" text not null primary key,
        "userId" text not null references "user" ("id") on delete cascade,
        "rpId" text not null,
        "publicKey" bytea not null,
        "counter" bigint not null default 0,
        "transports" text[],
        "createdAt" timestamptz not null default now());
      create table if not exists "orby_trail" (
        "userId" text not null references "user" ("id") on delete cascade,
        "day" date not null,
        "startedAt" timestamptz not null default now(),
        "ms" integer,
        primary key ("userId", "day"))`,
    )
    .catch(e => {
      ready = null
      throw e
    })
  return ready
}

const notFound = () => Response.json({ error: 'Not found.' }, { status: 404, headers: NO_STORE })
const refused = (error: string) => Response.json({ error }, { status: 400, headers: NO_STORE })

async function owner(request: Request) {
  const secret = process.env.BETTER_AUTH_SECRET
  const session = await auth.api.getSession({ headers: request.headers })
  return secret && session && isOwner(session.user.email) ? { user: session.user, secret } : null
}

function cookie(request: Request, name: string) {
  return (request.headers.get('cookie') ?? '')
    .split(/;\s*/)
    .find(c => c.startsWith(`${name}=`))
    ?.slice(name.length + 1)
}

function setCookie(request: Request, name: string, value: string, maxMs: number) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${name}=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxMs / 1000)}${secure}`
}

// A passkey belongs to the site it was made on, so localhost and the live site each need their own.
function site(request: Request) {
  const url = new URL(request.url)
  return { rpID: url.hostname, origin: url.origin }
}

async function passkeys(userId: string, rpId: string) {
  await ensureTables()
  const { rows } = await db.query(
    'select "id", "publicKey", "counter", "transports" from "orby_admin_passkey" where "userId" = $1 and "rpId" = $2',
    [userId, rpId],
  )
  return rows as { id: string; publicKey: Buffer; counter: string; transports: string[] | null }[]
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
  if (!verify(cookie(request, UNLOCK), 'unlock', me.user.id, me.secret)) {
    const keys = await passkeys(me.user.id, site(request).rpID)
    return Response.json({ unlocked: false, hasPasskey: keys.length > 0 }, { headers: NO_STORE })
  }
  await ensureTables()
  const { rows } = await db.query(USERS)
  const now = Date.now()
  return Response.json({ unlocked: true, me: me.user.id, users: rows.map(r => toAdminUser(r, now)) }, { headers: NO_STORE })
}

// Steps of the biometric check, named by `action`: options and then the signed answer, for setting up the passkey
// (allowed only while none exists for this site) or for unlocking; and `lock` to end the unlock early.
export async function POST(request: Request) {
  const me = await owner(request)
  if (!me) return notFound()
  const body = (await request.json().catch(() => null)) as { action?: string; response?: unknown } | null
  const { rpID, origin } = site(request)
  const keys = await passkeys(me.user.id, rpID)
  const expected = verify(cookie(request, CHALLENGE), 'challenge', me.user.id, me.secret)?.c

  const withChallenge = (options: { challenge: string }) =>
    Response.json(options, {
      headers: [
        ['Cache-Control', 'no-store'],
        [
          'Set-Cookie',
          setCookie(
            request,
            CHALLENGE,
            sign({ u: me.user.id, k: 'challenge', c: options.challenge, e: Date.now() + CHALLENGE_MS }, me.secret),
            CHALLENGE_MS,
          ),
        ],
      ],
    })
  const unlocked = () =>
    Response.json(
      { ok: true },
      {
        headers: [
          ['Cache-Control', 'no-store'],
          ['Set-Cookie', setCookie(request, UNLOCK, sign({ u: me.user.id, k: 'unlock', e: Date.now() + UNLOCK_MS }, me.secret), UNLOCK_MS)],
          ['Set-Cookie', setCookie(request, CHALLENGE, '', 0)],
        ],
      },
    )

  switch (body?.action) {
    case 'register-options':
      if (keys.length) return refused('Face ID / Touch ID is already set up here.')
      return withChallenge(
        await generateRegistrationOptions({
          rpName: 'Orby',
          rpID,
          userName: me.user.email,
          userDisplayName: me.user.name,
          attestationType: 'none',
          authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
        }),
      )
    case 'register': {
      if (keys.length || !expected) return refused('Start again.')
      const result = await verifyRegistrationResponse({
        response: body.response as Parameters<typeof verifyRegistrationResponse>[0]['response'],
        expectedChallenge: expected,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      }).catch(() => null)
      if (!result?.verified) return refused('That didn’t work. Try again.')
      const c = result.registrationInfo.credential
      await db.query(
        'insert into "orby_admin_passkey" ("id", "userId", "rpId", "publicKey", "counter", "transports") values ($1, $2, $3, $4, $5, $6)',
        [c.id, me.user.id, rpID, Buffer.from(c.publicKey), c.counter, c.transports ?? null],
      )
      // Setting up took the same biometric check, so it unlocks too.
      return unlocked()
    }
    case 'unlock-options':
      if (!keys.length) return refused('Set up Face ID / Touch ID first.')
      return withChallenge(
        await generateAuthenticationOptions({
          rpID,
          userVerification: 'required',
          allowCredentials: keys.map(k => ({ id: k.id, transports: k.transports ?? undefined })),
        }),
      )
    case 'unlock': {
      const response = body.response as Parameters<typeof verifyAuthenticationResponse>[0]['response']
      const key = keys.find(k => k.id === response?.id)
      if (!key || !expected) return refused('Start again.')
      const result = await verifyAuthenticationResponse({
        response,
        expectedChallenge: expected,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
          id: key.id,
          publicKey: new Uint8Array(key.publicKey),
          counter: Number(key.counter),
          transports: key.transports ?? undefined,
        },
      }).catch(() => null)
      if (!result?.verified) return refused('That didn’t work. Try again.')
      await db.query('update "orby_admin_passkey" set "counter" = $2 where "id" = $1', [key.id, result.authenticationInfo.newCounter])
      return unlocked()
    }
    case 'lock':
      return Response.json(
        { ok: true },
        {
          headers: [
            ['Cache-Control', 'no-store'],
            ['Set-Cookie', setCookie(request, UNLOCK, '', 0)],
          ],
        },
      )
    default:
      return refused('Unknown step.')
  }
}
