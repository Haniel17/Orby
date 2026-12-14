import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import { auth, db } from '@/lib/auth'
import { sign, verify } from '@/lib/admin'

// Server only. Face ID / Touch ID / the device passcode (a passkey on the device, user verification required), shared
// by the app lock (api/lock) and the admin page (api/admin). Every check ends in a short signed httpOnly cookie.

export const NO_STORE = { 'Cache-Control': 'no-store' }
export const APP_UNLOCK = 'orby_unlock'
export const APP_UNLOCK_MS = 15 * 60_000 // renewed every few minutes while Orby is open and in view (components/app-lock.tsx)
const CHALLENGE_MS = 5 * 60_000

export function readCookie(request: Request, name: string) {
  return (request.headers.get('cookie') ?? '')
    .split(/;\s*/)
    .find(c => c.startsWith(`${name}=`))
    ?.slice(name.length + 1)
}

export function cookieHeader(request: Request, name: string, value: string, maxMs: number, path: string) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
  return `${name}=${value}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(maxMs / 1000)}${secure}`
}

// A passkey belongs to the site it was made on, so localhost and the live site each need their own.
export function site(request: Request) {
  const url = new URL(request.url)
  return { rpID: url.hostname, origin: url.origin }
}

// Every person's device passkeys. The table kept its first name (from the admin page) because live data is in it.
// Created on first use; also in db/schema.sql.
let ready: Promise<unknown> | null = null
export function ensurePasskeyTable() {
  ready ??= db
    .query(
      `create table if not exists "orby_admin_passkey" (
        "id" text not null primary key,
        "userId" text not null references "user" ("id") on delete cascade,
        "rpId" text not null,
        "publicKey" bytea not null,
        "counter" bigint not null default 0,
        "transports" text[],
        "createdAt" timestamptz not null default now())`,
    )
    .catch(e => {
      ready = null
      throw e
    })
  return ready
}

export async function passkeys(userId: string, rpId: string) {
  await ensurePasskeyTable()
  const { rows } = await db.query(
    'select "id", "publicKey", "counter", "transports" from "orby_admin_passkey" where "userId" = $1 and "rpId" = $2',
    [userId, rpId],
  )
  return rows as { id: string; publicKey: Buffer; counter: string; transports: string[] | null }[]
}

const refused = (error: string, status = 400) => Response.json({ error }, { status, headers: NO_STORE })

type Me = { user: { id: string; email: string; name: string }; secret: string }

// The four steps of a passkey check, by `action`: options then the signed answer, to set one up (when `canRegister`
// allows) or to check one. A passing check returns `unlocked()`; anything else is a plain refusal. Null: not a step.
export async function passkeyStep(
  request: Request,
  me: Me,
  body: { action?: string; response?: unknown } | null,
  opts: { canRegister: (count: number) => boolean; registerRefusal: string; challenge: string; path: string; unlocked: () => Response },
): Promise<Response | null> {
  const { rpID, origin } = site(request)
  const keys = await passkeys(me.user.id, rpID)
  const expected = verify(readCookie(request, opts.challenge), 'challenge', me.user.id, me.secret)?.c
  const withChallenge = (options: { challenge: string }) =>
    Response.json(options, {
      headers: [
        ...Object.entries(NO_STORE),
        [
          'Set-Cookie',
          cookieHeader(
            request,
            opts.challenge,
            sign({ u: me.user.id, k: 'challenge', c: options.challenge, e: Date.now() + CHALLENGE_MS }, me.secret),
            CHALLENGE_MS,
            opts.path,
          ),
        ],
      ],
    })

  switch (body?.action) {
    case 'register-options':
      if (!opts.canRegister(keys.length)) return refused(opts.registerRefusal, 403)
      return withChallenge(
        await generateRegistrationOptions({
          rpName: 'Orby',
          rpID,
          userName: me.user.email,
          userDisplayName: me.user.name,
          attestationType: 'none',
          // A device that already holds one of this person's passkeys says so instead of making a second.
          excludeCredentials: keys.map(k => ({ id: k.id, transports: k.transports ?? undefined })) as never,
          authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
        }),
      )
    case 'register': {
      if (!opts.canRegister(keys.length)) return refused(opts.registerRefusal, 403)
      if (!expected) return refused('Start again.')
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
      // Setting up took the same check, so it unlocks too.
      return opts.unlocked()
    }
    case 'unlock-options':
      if (!keys.length) return refused('Set up Face ID, Touch ID or your passcode first.')
      return withChallenge(
        await generateAuthenticationOptions({
          rpID,
          userVerification: 'required',
          allowCredentials: keys.map(k => ({ id: k.id, transports: k.transports ?? undefined })) as never,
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
          transports: (key.transports ?? undefined) as never,
        },
      }).catch(() => null)
      if (!result?.verified) return refused('That didn’t work. Try again.')
      await db.query('update "orby_admin_passkey" set "counter" = $2 where "id" = $1', [key.id, result.authenticationInfo.newCounter])
      return opts.unlocked()
    }
    default:
      return null
  }
}

// For every API that hands out or changes someone's data: a session, plus the app unlock that only a passkey check
// (or a password sign-in moments ago) earns. 423 tells the app to show its lock screen.
export async function unlockedSession(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return { error: Response.json({ error: 'Sign in first.' }, { status: 401, headers: NO_STORE }) }
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret || !verify(readCookie(request, APP_UNLOCK), 'app', session.user.id, secret))
    return { error: Response.json({ error: 'Locked.' }, { status: 423, headers: NO_STORE }) }
  return { session }
}

// Signed in with the password moments ago (a session is new at each sign-in). Counts as an unlock for that long, and
// is the proof needed to add another device's passkey.
export const FRESH_MS = 5 * 60_000
export function isFresh(createdAt: Date | string, now = Date.now()) {
  const t = new Date(createdAt).getTime()
  return t <= now && now - t < FRESH_MS
}
