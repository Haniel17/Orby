import { db } from '@/lib/auth'
import { signedInSession } from '@/lib/passkey'
import { isPicture, shortName } from '@/lib/photo'
import { badges, boardName, levelOf, POINTS, streaks, weekStart, type PointKind } from '@/lib/points'
import { award, awardSave, ensurePointsTables, openDays } from '@/lib/points-db'
import { ensurePrivacyTables } from '@/lib/privacy'
import { readState } from '@/lib/saved-state'
import { trailDay } from '@/lib/trail'

// The points leaderboard (lib/points.ts). Joining is a choice: until then nothing is counted and nobody sees the
// person. Others see the name picked here, points and level, and the picture only if they turned that on.

const NO_STORE = { 'Cache-Control': 'no-store' }
const BOARD_MAX = 50

async function payload(user: { id: string; name: string }) {
  const day = trailDay(Date.now())
  const monday = weekStart(day)
  const [board, mine, days] = await Promise.all([
    db.query(
      `with "sums" as (
         select l."userId", l."name", l."showPhoto", l."joinedAt",
           coalesce(sum(p."points"), 0)::int as "all",
           coalesce(sum(p."points") filter (where p."day" >= $2), 0)::int as "week"
         from "orby_leader" l left join "orby_points" p on p."userId" = l."userId"
         where not exists (select 1 from "orby_deletion" d where d."userId" = l."userId")
         group by l."userId"),
       "ranked" as (
         select *, (row_number() over (order by "all" desc, "joinedAt"))::int as "allRank",
           (row_number() over (order by "week" desc, "all" desc, "joinedAt"))::int as "weekRank",
           (count(*) over ())::int as "people"
         from "sums")
       select r.*, case when r."showPhoto" then s."state"->'profile'->>'photo' end as "photo"
       from "ranked" r left join "orby_state" s on s."userId" = r."userId"
       where r."allRank" <= $3 or r."weekRank" <= $3 or r."userId" = $1`,
      [user.id, monday, BOARD_MAX],
    ),
    db.query(
      `select "kind", count(*)::int as "count", coalesce(sum("points") filter (where "day" = $2), 0)::int as "today"
       from "orby_points" where "userId" = $1 group by "kind"`,
      [user.id, day],
    ),
    openDays(user.id),
  ])
  const me = board.rows.find(r => r.userId === user.id)
  const count = Object.fromEntries(mine.rows.map(r => [r.kind, r.count])) as Partial<Record<PointKind, number>>
  const run = streaks(days, day)
  return {
    people: (board.rows[0]?.people ?? 0) as number,
    suggested: shortName(user.name),
    endsAt: Date.parse(`${monday}T00:00:00+05:30`) + 7 * 86_400_000,
    me: me
      ? {
          name: me.name as string,
          showPhoto: me.showPhoto as boolean,
          streak: run.current,
          today: Object.fromEntries(mine.rows.map(r => [r.kind, r.today])) as Partial<Record<PointKind, number>>,
          badges: badges(count, run.best),
        }
      : null,
    board: board.rows.map(r => ({
      name: r.name as string,
      week: r.week as number,
      all: r.all as number,
      weekRank: r.weekRank as number,
      allRank: r.allRank as number,
      level: levelOf(r.all).level,
      me: r.userId === user.id,
      // shortcut: pictures ride in the reply (~30 KB each), for the top ten only; give them a cached URL if boards grow.
      ...(isPicture(r.photo) && (r.weekRank <= 10 || r.allRank <= 10 || r.userId === user.id) ? { photo: r.photo as string } : {}),
    })),
  }
}
export type LeaderboardPayload = Awaited<ReturnType<typeof payload>>

const ready = () => Promise.all([ensurePointsTables(), ensurePrivacyTables()])

export async function GET(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  await ready()
  return Response.json(await payload(session.user), { headers: NO_STORE })
}

// join (also changes the name or picture choice once in) and leave, which erases the name and every point.
export async function POST(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  if (!request.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'Send JSON.' }, { status: 415 })
  const id = session.user.id
  const body = (await request.json().catch(() => null)) as { action?: unknown; name?: unknown; showPhoto?: unknown } | null
  await ready()

  if (body?.action === 'join') {
    const name = boardName(body.name)
    if (!name) return Response.json({ error: 'Use 2 to 24 letters or numbers for your name.' }, { status: 400 })
    await db.query(
      `insert into "orby_leader" ("userId", "name", "showPhoto") values ($1, $2, $3)
       on conflict ("userId") do update set "name" = excluded."name", "showPhoto" = excluded."showPhoto"`,
      [id, name, body.showPhoto === true],
    )
    // What was already done today counts straight away.
    const saved = await db.query(`select "state" from "orby_state" where "userId" = $1`, [id])
    const read = readState(saved.rows[0] ? JSON.stringify(saved.rows[0].state) : null)
    if (!read.recovered) await awardSave(id, read.state, read.state)
    const day = trailDay(Date.now())
    const solved = await db
      .query(`select 1 from "orby_trail" where "userId" = $1 and "day" = $2 and "ms" is not null`, [id, day])
      .catch(() => null) // no Trail table until someone has played
    if (solved?.rows[0]) await award(id, [{ key: `trail:${day}`, kind: 'trail', points: POINTS.trail }])
    return Response.json(await payload(session.user), { headers: NO_STORE })
  }
  if (body?.action === 'leave') {
    await db.query(`delete from "orby_leader" where "userId" = $1`, [id])
    return Response.json(await payload(session.user), { headers: NO_STORE })
  }
  return Response.json({ error: 'Unknown action.' }, { status: 400 })
}
