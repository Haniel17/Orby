import { timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/auth'
import { mailReady, sendMail } from '@/lib/mailer'
import { purgeDeletedAccounts } from '@/lib/privacy'
import { dueMails } from '@/lib/reminders'
import { readState } from '@/lib/saved-state'

// Called every 15 minutes by the Vercel schedule in vercel.json, with the CRON_SECRET; anyone else gets 401.
// Sends each verified person the reminder emails due for them (lib/reminders.ts), each one once.

const DAILY_CAP = 20 // per person, so one long list cannot use up the Gmail allowance for everyone
const NO_STORE = { 'Cache-Control': 'no-store' }

// Created on first use, like api/trail does. Also in db/schema.sql.
let ready: Promise<unknown> | null = null
function ensureTable() {
  ready ??= db
    .query(
      `create table if not exists "orby_email_sent" (
        "userId" text not null references "user" ("id") on delete cascade,
        "key" text not null,
        "sentAt" timestamptz not null default now(),
        primary key ("userId", "key"))`,
    )
    .catch(e => {
      ready = null
      throw e
    })
  return ready
}

function fromSchedule(request: Request) {
  const secret = process.env.CRON_SECRET
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  const want = Buffer.from(`Bearer ${secret}`)
  return Boolean(secret) && given.length === want.length && timingSafeEqual(given, want)
}

export async function GET(request: Request) {
  if (!fromSchedule(request)) return Response.json({ error: 'Unauthorized.' }, { status: 401, headers: NO_STORE })
  // Erasing accounts whose 7 days are up runs whether or not email is set up.
  const erased = await purgeDeletedAccounts().catch(e => (console.error('purge', e instanceof Error ? e.message : 'failed'), 0))
  if (!mailReady()) return Response.json({ status: 'off', reason: 'Gmail is not set up.', erased }, { headers: NO_STORE })
  await ensureTable()
  const site = process.env.BETTER_AUTH_URL ?? new URL(request.url).origin
  const now = new Date()

  // shortcut: reads every verified account on each run; fine for thousands, store next-due times past ~10k accounts.
  const { rows } = await db.query(
    `select s."userId", s."state", u."email",
       (select count(*) from "orby_email_sent" e where e."userId" = s."userId" and e."sentAt" > now() - interval '1 day') as "today"
     from "orby_state" s join "user" u on u."id" = s."userId" where u."emailVerified"`,
  )
  let sent = 0
  let failed = 0
  for (const row of rows) {
    const read = readState(JSON.stringify(row.state))
    if (read.recovered) continue
    let left = DAILY_CAP - Number(row.today)
    for (const mail of dueMails(read.state, now, site)) {
      if (left <= 0) break
      // Claim first: a run that overlaps this one finds the key taken and skips it.
      const claim = await db.query(`insert into "orby_email_sent" ("userId", "key") values ($1, $2) on conflict do nothing returning 1`, [
        row.userId,
        mail.key,
      ])
      if (!claim.rows[0]) continue
      try {
        await sendMail(row.email, mail.subject, mail.text)
        sent++
        left--
      } catch (e) {
        // Give the claim back so the next run tries again.
        await db.query(`delete from "orby_email_sent" where "userId" = $1 and "key" = $2`, [row.userId, mail.key])
        failed++
        console.error('reminder email', e instanceof Error ? e.message : 'failed')
      }
    }
  }
  await db.query(`delete from "orby_email_sent" where "sentAt" < now() - interval '60 days'`)
  return Response.json({ status: 'ok', people: rows.length, sent, failed, erased }, { headers: NO_STORE })
}
