import { db } from '@/lib/auth'
import { signedInSession } from '@/lib/passkey'
import { isPicture, shortName } from '@/lib/photo'
import { POINTS } from '@/lib/points'
import { award } from '@/lib/points-db'
import { lastClue, makePuzzle, solves, trailDay } from '@/lib/trail'

// Trail, the daily puzzle (lib/trail.ts). The server keeps the time: the clock starts when the person presses Start
// (which is also the first time they see the puzzle) and stops when they send a line that solves it, so times on the
// board cannot be typed in. The board lists everyone with an account by first name and last initial, never email.

const NO_STORE = { 'Cache-Control': 'no-store' }
const BOARD_MAX = 200
const PHOTOS = 20 // pictures ride in the reply (~30 KB each), so only the first few rows carry one

// The table is created on first use, so a new database (or Preview branch) needs no manual step. Also in db/schema.sql.
let ready: Promise<unknown> | null = null
function ensureTable() {
  ready ??= db
    .query(
      `create table if not exists "orby_trail" (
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

const secret = () => process.env.BETTER_AUTH_SECRET ?? 'orby-trail'

async function payload(userId: string, day: string) {
  const [mine, board] = await Promise.all([
    db.query(
      `select "ms", extract(epoch from (now() - "startedAt")) * 1000 as "elapsed" from "orby_trail" where "userId" = $1 and "day" = $2`,
      [userId, day],
    ),
    db.query(
      `select r.*, case when r."rank" <= ${PHOTOS} or r."id" = $2 then s."state"->'profile'->>'photo' end as "photo"
       from (select u."id", u."name", t."ms",
               (row_number() over (order by t."ms" asc nulls last, u."createdAt"))::int as "rank"
             from "user" u left join "orby_trail" t on t."userId" = u."id" and t."day" = $1) r
       left join "orby_state" s on s."userId" = r."id"
       where r."rank" <= ${BOARD_MAX} or r."id" = $2 order by r."rank"`,
      [day, userId],
    ),
  ])
  const row = mine.rows[0]
  const puzzle = makePuzzle(day, secret())
  const { clues, size } = puzzle
  return {
    day,
    started: Boolean(row),
    ms: row?.ms ?? null,
    elapsed: row ? Math.round(Number(row.elapsed)) : 0,
    grid: { size, numbers: lastClue(puzzle) }, // what kind of day it is, shown before Start
    puzzle: row ? { size, clues } : null, // only once the clock is running
    board: board.rows.map(r => ({
      name: shortName(r.name ?? ''),
      ms: r.ms ?? null,
      me: r.id === userId,
      ...(isPicture(r.photo) ? { photo: r.photo } : {}),
    })),
  }
}

export async function GET(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  const id = session.user.id
  await ensureTable()
  // ?mine: only whether this person has started or solved today's, for the card on Home.
  if (new URL(request.url).searchParams.has('mine')) {
    const day = trailDay(Date.now())
    const { rows } = await db.query(`select "ms" from "orby_trail" where "userId" = $1 and "day" = $2`, [id, day])
    return Response.json({ day, started: Boolean(rows[0]), ms: rows[0]?.ms ?? null }, { headers: NO_STORE })
  }
  return Response.json(await payload(id, trailDay(Date.now())), { headers: NO_STORE })
}

// { action: 'start' } starts today's clock (once). { action: 'finish', day, path } stops it if the line solves that day.
export async function POST(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  const id = session.user.id
  await ensureTable()
  const body = await request.json().catch(() => null)

  if (body?.action === 'start') {
    const day = trailDay(Date.now())
    await db.query(`insert into "orby_trail" ("userId", "day") values ($1, $2) on conflict do nothing`, [id, day])
    return Response.json(await payload(id, day), { headers: NO_STORE })
  }

  if (body?.action === 'finish' && typeof body.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.day)) {
    if (!solves(makePuzzle(body.day, secret()), body.path)) return Response.json({ error: 'That line doesn’t solve it.' }, { status: 400 })
    const solved = await db.query(
      `update "orby_trail" set "ms" = (extract(epoch from (now() - "startedAt")) * 1000)::integer
       where "userId" = $1 and "day" = $2 and "ms" is null`,
      [id, body.day],
    )
    const day = trailDay(Date.now())
    if (solved.rowCount && body.day === day) await award(id, [{ key: `trail:${day}`, kind: 'trail', points: POINTS.trail }])
    const done = await db.query(`select 1 from "orby_trail" where "userId" = $1 and "day" = $2`, [id, body.day])
    if (!done.rows[0]) return Response.json({ error: 'Start the puzzle first.' }, { status: 400 })
    return Response.json(await payload(id, body.day), { headers: NO_STORE })
  }

  return Response.json({ error: 'Unknown action.' }, { status: 400 })
}
