import { auth, db } from '@/lib/auth'
import { readState } from '@/lib/saved-state'

// A whole Orby state, photo included (2 MB picture ≈ 2.7 MB as text), stays well under this.
const MAX_BYTES = 4_000_000
const NO_STORE = { 'Cache-Control': 'no-store' }

async function userId(request: Request): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers })
  return session?.user.id ?? null
}

// The signed-in person's saved state and its revision, or state null and revision 0 for a new account, which also
// gets the name it signed up with to start from.
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers })
  if (!session) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const { rows } = await db.query('select "state", "revision" from "orby_state" where "userId" = $1', [session.user.id])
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
  const id = await userId(request)
  if (!id) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const base = Number(request.headers.get('X-Orby-Revision'))
  if (!Number.isInteger(base) || base < 0) return Response.json({ error: 'Missing revision.' }, { status: 428 })
  const text = await request.text()
  if (text.length > MAX_BYTES) return Response.json({ error: 'Too large.' }, { status: 413 })
  const read = readState(text)
  if (read.recovered) return Response.json({ error: 'Not valid Orby data.' }, { status: 400 })
  const json = JSON.stringify(read.state)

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
  if (rows[0]) return Response.json({ revision: Number(rows[0].revision) }, { headers: NO_STORE })

  const latest = await db.query('select "state", "revision" from "orby_state" where "userId" = $1', [id])
  return Response.json(
    { error: 'Changed on another device.', state: latest.rows[0]?.state ?? null, revision: Number(latest.rows[0]?.revision ?? 0) },
    { status: 409, headers: NO_STORE },
  )
}
