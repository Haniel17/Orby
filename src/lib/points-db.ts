import { db } from '@/lib/auth'
import { CAPS, earned, STREAKS, streaks, type Award } from '@/lib/points'
import type { OrbyState } from '@/lib/sample-data'
import { trailDay } from '@/lib/trail'
import type { Goal, Task } from '@/lib/types'

// Server only. The leaderboard's two tables: who joined, and every point they earned. Nothing is written about anyone
// who has not joined, and leaving erases both. Created on first use; also in db/schema.sql.
let ready: Promise<unknown> | null = null
export function ensurePointsTables() {
  ready ??= db
    .query(
      `create table if not exists "orby_leader" (
        "userId" text not null primary key references "user" ("id") on delete cascade,
        "name" text not null,
        "showPhoto" boolean not null default false,
        "joinedAt" timestamptz not null default now());
      create table if not exists "orby_points" (
        "userId" text not null references "orby_leader" ("userId") on delete cascade,
        "key" text not null,
        "kind" text not null,
        "points" integer not null,
        "day" date not null,
        primary key ("userId", "key"));
      create index if not exists "orby_points_day_idx" on "orby_points" ("day")`,
    )
    .catch(e => {
      ready = null
      throw e
    })
  return ready
}

// Points never get in the way of saving or opening: a failure is logged and the request carries on.
const quietly = <T>(work: Promise<T>) => work.catch(e => (console.error('points', e instanceof Error ? e.message : 'failed'), null))

// The tasks and goals a save is about to replace; null for anyone who has not joined, who earns nothing.
export const beforeSave = (userId: string) =>
  quietly(
    ensurePointsTables()
      .then(() =>
        db.query(
          `select s."state"->'tasks' as "tasks", s."state"->'goals' as "goals"
           from "orby_leader" l left join "orby_state" s on s."userId" = l."userId" where l."userId" = $1`,
          [userId],
        ),
      )
      .then(({ rows }) => (rows[0] ? { tasks: (rows[0].tasks ?? []) as Task[], goals: (rows[0].goals ?? []) as Goal[] } : null)),
  )

export const award = (userId: string, awards: Award[]) => quietly(give(userId, awards))
export const awardSave = (userId: string, prev: { tasks: Task[]; goals: Goal[] }, next: OrbyState) =>
  award(userId, earned(prev, next, trailDay(Date.now())))

async function give(userId: string, awards: Award[]) {
  await ensurePointsTables()
  const day = trailDay(Date.now())
  // The caps hold across saves too: what is already paid is dropped first, then what today already has is counted.
  const { rows } = await db.query(
    `select "key", "kind", "day" = $2 as "today" from "orby_points" where "userId" = $1 and ("day" = $2 or "key" = any($3::text[]))`,
    [userId, day, awards.map(a => a.key)],
  )
  const left: Partial<Record<Award['kind'], number>> = { ...CAPS }
  for (const r of rows as { kind: Award['kind']; today: boolean }[]) if (r.today && left[r.kind] !== undefined) left[r.kind]!--
  const paid = new Set(rows.map(r => r.key))
  const allowed = awards.filter(a => !paid.has(a.key) && (left[a.kind] === undefined || left[a.kind]!-- > 0))
  const fresh = await insert(userId, day, allowed)
  if (!fresh.includes(`open:${day}`)) return
  // First visit of the day: a streak that just reached a milestone earns its bonus.
  const { current } = streaks(await openDays(userId), day)
  if (STREAKS[current]) await insert(userId, day, [{ key: `streak:${current}:${day}`, kind: 'streak', points: STREAKS[current] }])
}

async function insert(userId: string, day: string, awards: Award[]): Promise<string[]> {
  if (awards.length === 0) return []
  const { rows } = await db.query(
    `insert into "orby_points" ("userId", "key", "kind", "points", "day")
     select $1, a."key", a."kind", a."points", $2::date
     from unnest($3::text[], $4::text[], $5::int[]) as a("key", "kind", "points")
     where exists (select 1 from "orby_leader" where "userId" = $1)
     on conflict do nothing returning "key"`,
    [userId, day, awards.map(a => a.key), awards.map(a => a.kind), awards.map(a => a.points)],
  )
  return rows.map(r => r.key)
}

export async function openDays(userId: string): Promise<string[]> {
  const { rows } = await db.query(
    `select to_char("day", 'YYYY-MM-DD') as "day" from "orby_points" where "userId" = $1 and "kind" = 'open'`,
    [userId],
  )
  return rows.map(r => r.day)
}
