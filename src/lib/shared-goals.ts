import { db } from '@/lib/auth'

// Server only. Goals several people save towards. Members see each other's short name and how much each has put in,
// and nothing else of each other's Orby. The invite token is the only way in. Created on first use; also in db/schema.sql.
let ready: Promise<unknown> | null = null
export function ensureSharedGoalTables() {
  ready ??= db
    .query(
      `create table if not exists "orby_shared_goal" (
        "id" text not null primary key,
        "name" text not null,
        "target" bigint not null,
        "due" date,
        "token" text not null unique,
        "createdAt" timestamptz not null default now());
      create table if not exists "orby_shared_member" (
        "goalId" text not null references "orby_shared_goal" ("id") on delete cascade,
        "userId" text not null references "user" ("id") on delete cascade,
        "name" text not null,
        "saved" bigint not null default 0,
        "joinedAt" timestamptz not null default now(),
        primary key ("goalId", "userId"));
      create index if not exists "orby_shared_member_userId_idx" on "orby_shared_member" ("userId")`,
    )
    .catch(e => {
      ready = null
      throw e
    })
  return ready
}

// A goal goes with its last member, whether they left or their account was erased.
export async function dropEmptySharedGoals() {
  await ensureSharedGoalTables()
  await db.query(`delete from "orby_shared_goal" g where not exists (select 1 from "orby_shared_member" m where m."goalId" = g."id")`)
}
