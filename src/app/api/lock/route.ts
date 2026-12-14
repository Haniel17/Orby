import { auth } from '@/lib/auth'
import { sign, verify } from '@/lib/admin'
import { APP_UNLOCK, APP_UNLOCK_MS, NO_STORE, cookieHeader, isFresh, passkeyStep, passkeys, readCookie, site } from '@/lib/passkey'

// The app lock (components/app-lock.tsx). Each time Orby opens, the app is locked here first; Face ID, Touch ID or the
// device passcode (a passkey) unlocks it. Signing in with the password counts too, for a few minutes after: that is
// the way in on a device without passkeys, and the proof needed to add one more device.

const CHALLENGE = 'orby_lock_challenge'
const PATH = '/api'

export async function POST(request: Request) {
  const secret = process.env.BETTER_AUTH_SECRET
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session || !secret) return Response.json({ error: 'Sign in first.' }, { status: 401, headers: NO_STORE })
  const me = { user: session.user, secret }
  const fresh = isFresh(session.session.createdAt)
  const body = (await request.json().catch(() => null)) as { action?: string; response?: unknown } | null

  const unlocked = () =>
    Response.json(
      { ok: true },
      {
        headers: [
          ...Object.entries(NO_STORE),
          [
            'Set-Cookie',
            cookieHeader(
              request,
              APP_UNLOCK,
              sign({ u: me.user.id, k: 'app', e: Date.now() + APP_UNLOCK_MS }, secret),
              APP_UNLOCK_MS,
              PATH,
            ),
          ],
          ['Set-Cookie', cookieHeader(request, CHALLENGE, '', 0, PATH)],
        ],
      },
    )

  switch (body?.action) {
    // Locks (ends any unlock) and says what this person can do: unlock with a passkey, or set one up.
    case 'lock': {
      const keys = await passkeys(me.user.id, site(request).rpID)
      return Response.json(
        { user: me.user.id, hasPasskey: keys.length > 0, fresh },
        { headers: [...Object.entries(NO_STORE), ['Set-Cookie', cookieHeader(request, APP_UNLOCK, '', 0, PATH)]] },
      )
    }
    // Keeps an unlock going while Orby stays open and in view; an ended one stays ended.
    case 'renew':
      return verify(readCookie(request, APP_UNLOCK), 'app', me.user.id, secret)
        ? unlocked()
        : Response.json({ error: 'Locked.' }, { status: 423, headers: NO_STORE })
    case 'password':
      return fresh ? unlocked() : Response.json({ error: 'Sign in with your password again.' }, { status: 403, headers: NO_STORE })
  }
  const step = await passkeyStep(request, me, body, {
    // The first passkey needs only the session; each one after it needs a password sign-in moments ago, so a stolen
    // session alone can never add its own device.
    canRegister: count => count === 0 || fresh,
    registerRefusal: 'To add this device, sign in with your password first.',
    challenge: CHALLENGE,
    path: PATH,
    unlocked,
  })
  return step ?? Response.json({ error: 'Unknown step.' }, { status: 400, headers: NO_STORE })
}
