import { auth, db } from '@/lib/auth'
import { readState } from '@/lib/saved-state'

// A whole Orby state, photo included (2 MB picture ≈ 2.7 MB as text), stays well under this.
const MAX_BYTES = 4_000_000

async function userId(request: Request): Promise<string | null> {
  const session = await auth.api.getSession({ headers: request.headers })
  return session?.user.id ?? null
}

// The signed-in person's saved state, or null when they have none yet (a new account).
export async function GET(request: Request) {
  const id = await userId(request)
  if (!id) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const { rows } = await db.query('select "state" from "orby_state" where "userId" = $1', [id])
  return Response.json({ state: rows[0]?.state ?? null }, { headers: { 'Cache-Control': 'no-store' } })
}

// Replaces the saved state. The body gets the same checks as data read from the device; anything else is refused.
export async function PUT(request: Request) {
  const id = await userId(request)
  if (!id) return Response.json({ error: 'Sign in first.' }, { status: 401 })
  const text = await request.text()
  if (text.length > MAX_BYTES) return Response.json({ error: 'Too large.' }, { status: 413 })
  const read = readState(text)
  if (read.recovered) return Response.json({ error: 'Not valid Orby data.' }, { status: 400 })
  await db.query(
    `insert into "orby_state" ("userId", "state", "updatedAt") values ($1, $2, now())
     on conflict ("userId") do update set "state" = excluded."state", "updatedAt" = now()`,
    [id, JSON.stringify(read.state)],
  )
  return new Response(null, { status: 204 })
}
