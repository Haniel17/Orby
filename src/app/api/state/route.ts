import { db } from '@/lib/auth'
import { signedInSession } from '@/lib/passkey'
import { POINTS } from '@/lib/points'
import { award, awardSave, beforeSave } from '@/lib/points-db'
import { readState } from '@/lib/saved-state'
import { trailDay } from '@/lib/trail'

// A whole Orby state, photo included (2 MB picture ≈ 2.7 MB as text), stays well under this.
const MAX_BYTES = 4_000_000
const NO_STORE = { 'Cache-Control': 'no-store' }

// The signed-in person's saved state and its revision, or state null and revision 0 for a new account, which also
// gets the name it signed up with to start from.
export async function GET(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  const [{ rows }] = await Promise.all([
    db.query('select "state", "revision" from "orby_state" where "userId" = $1', [session.user.id]),
    // Opening Orby counts towards the leaderboard, for those who joined.
    award(session.user.id, [{ key: `open:${trailDay(Date.now())}`, kind: 'open', points: POINTS.open }]),
  ])
  const state = rows[0]?.state ?? null
  return Response.json(
    { state, revision: Number(rows[0]?.revision ?? 0), ...(state === null ? { name: session.user.name ?? '' } : {}) },
    { headers: NO_STORE },
  )
}

// Replaces the saved state, but only if the device saw the latest revision (X-Orby-Revision), so a device holding an
// old copy can never overwrite newer changes from another one. The body gets the same checks as data read from the
// device; anything else is refused. 409 sends back the newer copy for the device to show.
export async function PUT(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  const id = session.user.id
  const base = Number(request.headers.get('X-Orby-Revision'))
  if (!Number.isSafeInteger(base) || base < 0) return Response.json({ error: 'Missing revision.' }, { status: 428 })
  const text = await request.text()
  if (text.length > MAX_BYTES) return Response.json({ error: 'Too large.' }, { status: 413 })
  const read = readState(text)
  if (read.recovered) return Response.json({ error: 'Not valid Orby data.' }, { status: 400 })
  // Half an emoji (cut by a length limit) or a null character is refused by the database, and would block every later save.
  const json = JSON.stringify(read.state, (_, v) => (typeof v === 'string' ? v.toWellFormed().replaceAll('\0', '') : v))
  const before = await beforeSave(id)

  const { rows } =
    base === 0
      ? await db.query(
          `insert into "orby_state" ("userId", "state", "revision") values ($1, $2, 1)
           on conflict ("userId") do nothing returning "revision"`,
          [id, json],
        )
      : await db.query(
          `update "orby_state" set "state" = $2, "revision" = "revision" + 1, "updatedAt" = now()
           where "userId" = $1 and "revision" = $3 returning "revision"`,
          [id, json, base],
        )
  if (rows[0]) {
    if (before) await awardSave(id, before, read.state)
    return Response.json({ revision: Number(rows[0].revision) }, { headers: NO_STORE })
  }

  const latest = await db.query(`select "state", "revision", "state" = $2::jsonb as "same" from "orby_state" where "userId" = $1`, [
    id,
    json,
  ])
  // The same save sent again because its first answer never arrived: it is already in.
  if (latest.rows[0]?.same && Number(latest.rows[0].revision) === base + 1)
    return Response.json({ revision: base + 1 }, { headers: NO_STORE })
  return Response.json(
    { error: 'Changed on another device.', state: latest.rows[0]?.state ?? null, revision: Number(latest.rows[0]?.revision ?? 0) },
    { status: 409, headers: NO_STORE },
  )
}
