import { db } from '@/lib/auth'
import { CONSENT_VERSION } from '@/lib/consent'
import { signedInSession } from '@/lib/passkey'
import { DELETE_AFTER_DAYS, ensurePrivacyTables } from '@/lib/privacy'

const NO_STORE = { 'Cache-Control': 'no-store' }

// Which version of the policy this person agreed to, and when their account will be erased if they asked for that.
export async function GET(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  await ensurePrivacyTables()
  const { rows } = await db.query(
    `select (select "version" from "orby_consent" where "userId" = $1) as "consent",
       (select "requestedAt" + make_interval(days => $2) from "orby_deletion" where "userId" = $1) as "deleteAt"`,
    [session.user.id, DELETE_AFTER_DAYS],
  )
  return Response.json({ consent: rows[0]?.consent ?? null, deleteAt: rows[0]?.deleteAt ?? null }, { headers: NO_STORE })
}

// consent: records agreement to the current policy. delete: erases the account in 7 days and signs out everywhere.
// keep: cancels a pending deletion.
export async function POST(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  // Only Orby's own pages send JSON; a form on another site cannot, so it can never trigger these.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'Send JSON.' }, { status: 415 })
  const id = session.user.id
  const body = (await request.json().catch(() => null)) as { action?: unknown; version?: unknown } | null
  await ensurePrivacyTables()
  switch (body?.action) {
    case 'consent':
      if (body.version !== CONSENT_VERSION) return Response.json({ error: 'Out of date. Reload Orby.' }, { status: 409 })
      await db.query(
        `insert into "orby_consent" ("userId", "version") values ($1, $2)
         on conflict ("userId") do update set "version" = excluded."version", "acceptedAt" = now()`,
        [id, CONSENT_VERSION],
      )
      return Response.json({ ok: true }, { headers: NO_STORE })
    case 'delete':
      await db.query(`insert into "orby_deletion" ("userId") values ($1) on conflict do nothing`, [id])
      // Every device is signed out; signing in again within the 7 days offers to keep the account.
      await db.query(`delete from "session" where "userId" = $1`, [id])
      return Response.json({ ok: true }, { headers: NO_STORE })
    case 'keep':
      await db.query(`delete from "orby_deletion" where "userId" = $1`, [id])
      return Response.json({ ok: true }, { headers: NO_STORE })
    default:
      return Response.json({ error: 'Unknown action.' }, { status: 400 })
  }
}
