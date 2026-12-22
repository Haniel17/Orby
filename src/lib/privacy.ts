import { db } from '@/lib/auth'
import { DELETE_AFTER_DAYS } from '@/lib/consent'
import { dropEmptySharedGoals } from '@/lib/shared-goals'

export { DELETE_AFTER_DAYS }

// Created on first use, like api/trail does. Also in db/schema.sql.
let ready: Promise<unknown> | null = null
export function ensurePrivacyTables() {
  ready ??= db
    .query(
      `create table if not exists "orby_consent" (
        "userId" text not null primary key references "user" ("id") on delete cascade,
        "version" text not null,
        "acceptedAt" timestamptz not null default now());
      create table if not exists "orby_deletion" (
        "userId" text not null primary key references "user" ("id") on delete cascade,
        "requestedAt" timestamptz not null default now())`,
    )
    .catch(e => {
      ready = null
      throw e
    })
  return ready
}

// Erases every account whose deletion was asked for more than 7 days ago. Everything of theirs goes with the user row
// (every table references it with on delete cascade). Run by the 15-minute schedule (api/reminders).
export async function purgeDeletedAccounts(): Promise<number> {
  await ensurePrivacyTables()
  const { rowCount } = await db.query(
    `delete from "user" where "id" in
       (select "userId" from "orby_deletion" where "requestedAt" < now() - make_interval(days => $1))`,
    [DELETE_AFTER_DAYS],
  )
  if (rowCount) await dropEmptySharedGoals()
  return rowCount ?? 0
}
