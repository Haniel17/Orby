import { isDeepStrictEqual } from 'node:util'
import { db } from '@/lib/auth'
import { signedInSession } from '@/lib/passkey'
import { POINTS } from '@/lib/points'
import { award, awardSave, beforeSave } from '@/lib/points-db'
import { readState } from '@/lib/saved-state'
import { loadSaved, writeState } from '@/lib/state-db'
import { applyPatch, isPatch } from '@/lib/state-patch'
import { trailDay } from '@/lib/trail'

// A whole Orby state, photo included (2 MB picture ≈ 2.7 MB as text), stays well under this.
const MAX_BYTES = 4_000_000
const NO_STORE = { 'Cache-Control': 'no-store' }

// The signed-in person's saved state and its revision, or state null and revision 0 for a new account, which also
// gets the name it signed up with to start from. With ?since=revision, a device already up to date gets no state back.
export async function GET(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  const id = session.user.id
  const since = Number(new URL(request.url).searchParams.get('since'))
  // Opening Orby counts towards the leaderboard, for those who joined.
  const opened = award(id, [{ key: `open:${trailDay(Date.now())}`, kind: 'open', points: POINTS.open }])
  if (Number.isSafeInteger(since) && since > 0) {
    const [{ rows }] = await Promise.all([
      db.query('select 1 from "orby_state" where "userId" = $1 and "revision" = $2', [id, since]),
      opened,
    ])
    if (rows[0]) return Response.json({ revision: since }, { headers: NO_STORE })
  }
  const [saved] = await Promise.all([loadSaved(id), opened])
  return Response.json(
    saved ? { state: saved.state, revision: saved.revision } : { state: null, revision: 0, name: session.user.name ?? '' },
    { headers: NO_STORE },
  )
}

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

// Saves a change (lib/state-patch.ts) or a whole state, but only if the device saw the latest revision
// (X-Orby-Revision), so a device holding an old copy can never overwrite newer changes from another one. The result gets
// the same checks as data read from the device; anything else is refused. 409 sends back the newer copy for the device
// to show.
export async function PUT(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  const id = session.user.id
  const base = Number(request.headers.get('X-Orby-Revision'))
  if (!Number.isSafeInteger(base) || base < 0) return Response.json({ error: 'Missing revision.' }, { status: 428 })
  const saveId = request.headers.get('X-Orby-Save')?.slice(0, 64) || null
  const text = await request.text()
  if (text.length > MAX_BYTES) return Response.json({ error: 'Too large.' }, { status: 413 })
  const body = parsed(text)
  const [before, saved] = await Promise.all([beforeSave(id), loadSaved(id)])

  // A change only means something on top of the copy it was made from.
  const current = (saved?.revision ?? 0) === base
  let next: unknown = null
  if (current || !isPatch(body)) {
    const read = readState(JSON.stringify(isPatch(body) && saved ? applyPatch(saved.state, body) : body))
    if (read.recovered) return Response.json({ error: 'Not valid Orby data.' }, { status: 400 })
    // Half an emoji (cut by a length limit) or a null character is refused by the database, and would block every later save.
    const json = JSON.stringify(read.state, (_, v) => (typeof v === 'string' ? v.toWellFormed().replaceAll('\0', '') : v))
    if (json.length > MAX_BYTES) return Response.json({ error: 'Too large.' }, { status: 413 })
    next = JSON.parse(json)
    if (current && (await writeState(id, next, base, saveId, saved?.photos ?? []))) {
      if (before) await awardSave(id, before, read.state)
      return Response.json({ revision: base + 1 }, { headers: NO_STORE })
    }
  }

  const latest = current ? await loadSaved(id) : saved
  // The same save sent again because its first answer never arrived: it is already in. Older versions of the app send no
  // X-Orby-Save, so theirs is recognised by being the same state.
  if (latest?.revision === base + 1 && (saveId ? latest.saveId === saveId : isDeepStrictEqual(latest.state, next)))
    return Response.json({ revision: base + 1 }, { headers: NO_STORE })
  return Response.json(
    { error: 'Changed on another device.', state: latest?.state ?? null, revision: latest?.revision ?? 0 },
    { status: 409, headers: NO_STORE },
  )
}
