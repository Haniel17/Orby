import { db } from '@/lib/auth'
import { DELETE_AFTER_DAYS } from '@/lib/consent'
import { dropEmptySharedGoals } from '@/lib/shared-goals'

export { DELETE_AFTER_DAYS }

// Erases every account whose deletion was asked for more than 7 days ago. Everything of theirs goes with the user row
// (every table references it with on delete cascade). Run by the 15-minute schedule (api/reminders).
export async function purgeDeletedAccounts(): Promise<number> {
  const { rowCount } = await db.query(
    `delete from "user" where "id" in
       (select "userId" from "orby_deletion" where "requestedAt" < now() - make_interval(days => $1))`,
    [DELETE_AFTER_DAYS],
  )
  if (rowCount) await dropEmptySharedGoals()
  return rowCount ?? 0
}
