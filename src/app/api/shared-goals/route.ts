import { randomBytes, randomUUID } from 'node:crypto'
import { db } from '@/lib/auth'
import { checkGoalInput } from '@/lib/goals'
import { signedInSession } from '@/lib/passkey'
import { shortName } from '@/lib/photo'
import { dropEmptySharedGoals, ensureSharedGoalTables } from '@/lib/shared-goals'
import { trailDay } from '@/lib/trail'

const NO_STORE = { 'Cache-Control': 'no-store' }
const GOALS_MAX = 20 // per person
const MEMBERS_MAX = 20 // per goal
const newToken = () => randomBytes(18).toString('base64url')

// Oldest member first: they started the goal (or have been in it longest) and can remove others.
async function goalsOf(userId: string) {
  const { rows } = await db.query(
    `select g."id", g."name", g."target", to_char(g."due", 'YYYY-MM-DD') as "due", g."token",
       json_agg(json_build_object('id', m."userId", 'name', m."name", 'saved', m."saved", 'me', m."userId" = $1)
         order by m."joinedAt", m."userId") as "members"
     from "orby_shared_goal" g join "orby_shared_member" m on m."goalId" = g."id"
     where g."id" in (select "goalId" from "orby_shared_member" where "userId" = $1)
     group by g."id" order by g."createdAt"`,
    [userId],
  )
  return rows.map(r => ({
    id: r.id as string,
    name: r.name as string,
    target: Number(r.target),
    due: (r.due ?? undefined) as string | undefined,
    token: r.token as string,
    members: r.members as { id: string; name: string; saved: number; me: boolean }[],
  }))
}
export type SharedGoal = Awaited<ReturnType<typeof goalsOf>>[number]

const reply = async (userId: string) => Response.json({ goals: await goalsOf(userId) }, { headers: NO_STORE })
const refuse = (error: string, status = 400) => Response.json({ error }, { status, headers: NO_STORE })

export async function GET(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  await ensureSharedGoalTables()
  return reply(session.user.id)
}

type Body = {
  action?: unknown
  id?: unknown
  token?: unknown
  name?: unknown
  target?: unknown
  due?: unknown
  amount?: unknown
  member?: unknown
}

// peek (what an invite is for, before joining), join, create, move (money in or out), leave, and remove (a member).
export async function POST(request: Request) {
  const { session, error } = await signedInSession(request)
  if (!session) return error
  // Only Orby's own pages send JSON; a form on another site cannot, so it can never trigger these.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return refuse('Send JSON.', 415)
  const me = session.user.id
  const body = ((await request.json().catch(() => null)) ?? {}) as Body
  const text = (v: unknown) => (typeof v === 'string' ? v.slice(0, 100).toWellFormed().replaceAll('\0', '') : '') // what the database accepts
  await ensureSharedGoalTables()

  const mine = async () => Number((await db.query(`select count(*) from "orby_shared_member" where "userId" = $1`, [me])).rows[0].count)

  switch (body.action) {
    case 'peek': {
      const { rows } = await db.query(
        `select g."name", g."target", count(m.*)::int as "people", coalesce(bool_or(m."userId" = $2), false) as "joined"
         from "orby_shared_goal" g left join "orby_shared_member" m on m."goalId" = g."id" where g."token" = $1 group by g."id"`,
        [text(body.token), me],
      )
      if (!rows[0]) return refuse('This invite no longer works. Ask for a new link.', 404)
      return Response.json({ invite: { ...rows[0], target: Number(rows[0].target) } }, { headers: NO_STORE })
    }
    case 'join': {
      if ((await mine()) >= GOALS_MAX) return refuse(`You can be in ${GOALS_MAX} shared goals at a time.`)
      // The goal is held while its people are counted, so many joining at once can't go over the limit.
      const client = await db.connect()
      let problem: Response | undefined
      try {
        await client.query('begin')
        const goal = (await client.query(`select "id" from "orby_shared_goal" where "token" = $1 for update`, [text(body.token)])).rows[0]
        if (!goal) problem = refuse('This invite no longer works. Ask for a new link.', 404)
        else {
          const { rowCount } = await client.query(
            `insert into "orby_shared_member" ("goalId", "userId", "name") select $1, $2, $3
             where (select count(*) from "orby_shared_member" where "goalId" = $1 and "userId" <> $2) < ${MEMBERS_MAX}
             on conflict ("goalId", "userId") do update set "name" = excluded."name"`,
            [goal.id, me, shortName(session.user.name)],
          )
          if (!rowCount) problem = refuse('This goal is full.')
        }
        await client.query('commit')
      } catch (e) {
        await client.query('rollback').catch(() => {})
        throw e
      } finally {
        client.release()
      }
      return problem ?? reply(me)
    }
    case 'create': {
      const input = { name: text(body.name), target: Number(body.target), due: text(body.due) || undefined }
      const problem = checkGoalInput(input, trailDay(Date.now()))
      if (problem) return refuse(problem.message)
      if ((await mine()) >= GOALS_MAX) return refuse(`You can be in ${GOALS_MAX} shared goals at a time.`)
      const id = randomUUID()
      // One statement, so a goal is never left without its first member.
      await db.query(
        `with "g" as (insert into "orby_shared_goal" ("id", "name", "target", "due", "token") values ($1, $2, $3, $4, $5) returning "id")
         insert into "orby_shared_member" ("goalId", "userId", "name") select "id", $6, $7 from "g"`,
        [id, input.name.trim(), input.target, input.due ?? null, newToken(), me, shortName(session.user.name)],
      )
      return reply(me)
    }
    case 'move': {
      const amount = Number(body.amount)
      if (!Number.isSafeInteger(amount) || amount === 0) return refuse('Enter an amount.')
      const { rowCount } = await db.query(
        `update "orby_shared_member" set "saved" = "saved" + $3
         where "goalId" = $1 and "userId" = $2 and "saved" + $3 between 0 and ${Number.MAX_SAFE_INTEGER}`,
        [text(body.id), me, amount],
      )
      if (!rowCount) return refuse(amount < 0 ? 'You can’t take out more than you put in.' : 'That amount is too large.')
      return reply(me)
    }
    case 'leave':
      await db.query(`delete from "orby_shared_member" where "goalId" = $1 and "userId" = $2`, [text(body.id), me])
      await dropEmptySharedGoals()
      return reply(me)
    case 'remove': {
      const goal = (await goalsOf(me)).find(g => g.id === body.id)
      if (!goal?.members[0].me || body.member === me) return refuse('Only the person who started this goal can do that.', 403)
      await db.query(`delete from "orby_shared_member" where "goalId" = $1 and "userId" = $2`, [goal.id, text(body.member)])
      // Their old link must not let them straight back in.
      await db.query(`update "orby_shared_goal" set "token" = $2 where "id" = $1`, [goal.id, newToken()])
      return reply(me)
    }
    default:
      return refuse('Unknown action.')
  }
}
