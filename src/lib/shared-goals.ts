import { db } from '@/lib/auth'

// Server only. Goals several people save towards. Members see each other's short name and how much each has put in,
// and nothing else of each other's Orby. The invite token is the only way in.

// A goal goes with its last member, whether they left or their account was erased.
export async function dropEmptySharedGoals() {
  await db.query(`delete from "orby_shared_goal" g where not exists (select 1 from "orby_shared_member" m where m."goalId" = g."id")`)
}
