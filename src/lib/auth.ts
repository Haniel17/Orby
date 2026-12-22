import { createHash } from 'node:crypto'
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware, isAPIError } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { Pool } from 'pg'
import { attachDatabasePool, waitUntil } from '@vercel/functions'
import { mailReady, sendMail } from './mailer'
import { report } from './report'

// One pool per server instance; Neon's pooled address does the real connection sharing.
// A query or connection that hangs fails in seconds, so the app can try again rather than wait on it.
export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 8000,
  query_timeout: 15_000,
})
// A resting connection the database closes is replaced on the next query; unheard, this error would stop the server.
db.on('error', e => console.error('db', e.message))
attachDatabasePool(db) // closes resting connections before Vercel pauses the server

// Counts one more use of `key` and says whether that is over `max` in this window. Shares Better Auth's table, which
// clears rows older than its longest window (an hour, for sign-ups below), so keep `seconds` within that.
export async function overLimit(key: string, max: number, seconds: number) {
  const now = Date.now()
  const { rows } = await db.query(
    `insert into "rateLimit" as r ("id", "key", "count", "lastRequest") values ($1, $1, 1, $2)
     on conflict ("key") do update set
       "count" = case when r."lastRequest" <= $3 then 1 else r."count" + 1 end,
       "lastRequest" = case when r."lastRequest" <= $3 then $2 else r."lastRequest" end
     returning "count"`,
    [key, now, now - seconds * 1000],
  )
  return rows[0].count > max
}
const emailKey = (what: string, email: string) => `${what}:${createHash('sha256').update(email.trim().toLowerCase()).digest('hex')}`

// At most 5 confirmation emails an hour to one address, and none past 300 sign-ups in a day, so nobody can use Orby to
// flood an inbox or use up the day's sending allowance.
async function mayConfirm(email: string) {
  if (await overLimit(emailKey('confirm', email), 5, 3600)) return false
  const { rows } = await db.query(`select count(*)::int as "today" from "user" where "createdAt" > now() - interval '1 day'`)
  return rows[0].today <= 300
}

export const auth = betterAuth({
  database: db,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    // One-time link, good for an hour. Not awaited, so the reply never shows whether an address has an account.
    sendResetPassword: async ({ user, url, token }) => {
      // The code goes after a #, so it reaches no server log or page count (components/reset-password.tsx reads it).
      const link = `${new URL(url).origin}/reset-password#${token}`
      const text = `Hi ${user.name.split(/\s+/)[0] || 'there'},\n\nChoose a new password for Orby:\n${link}\n\nThe link works once, for one hour. If you didn't ask for this, ignore this email: your password stays the same.`
      waitUntil(sendMail(user.email, 'Reset your Orby password', text).catch(e => report('reset email', e)))
    },
    revokeSessionsOnPasswordReset: true,
    // Someone who used up their password tries before resetting can sign in straight away.
    onPasswordReset: async ({ user }) => {
      await db.query('delete from "rateLimit" where "key" = $1', [emailKey('sign-in', user.email)])
    },
  },
  // Reminder emails go only to confirmed addresses, so nobody can sign up with someone else's email to send them mail.
  // Signing in does not wait on it. Not awaited, so the reply time never shows whether an address has an account.
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 24 * 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      if (!mailReady()) return
      const text = `Hi ${user.name.split(/\s+/)[0] || 'there'},\n\nConfirm this address to get Orby reminders by email:\n${url}\n\nThe link works for 24 hours. If you didn't sign up for Orby, ignore this email.`
      // waitUntil: the reply does not wait, but Vercel keeps the server awake until the email has gone.
      waitUntil(
        mayConfirm(user.email)
          .then(ok => (ok ? sendMail(user.email, 'Confirm your email for Orby', text) : undefined))
          .catch(e => report('verify email', e)),
      )
    },
  },
  // Better Auth answers its own failures, so they never reach Next's error hook. A wrong password is not one of them.
  onAPIError: {
    onError: e => {
      if (!isAPIError(e) || e.statusCode >= 500) report('sign-in', e)
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // stay signed in for 30 days of no use
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  // Counted in the database so every server instance shares the limit against password guessing.
  // These are per internet address, which a whole college or phone network can share, so sign-ups get room.
  rateLimit: {
    enabled: true,
    storage: 'database',
    customRules: { '/send-verification-email': { window: 60, max: 3 }, '/sign-up/email': { window: 3600, max: 50 } },
  },
  // Password tries and reset links are also counted per email address, whoever is asking and whether or not it has an account.
  hooks: {
    before: createAuthMiddleware(async ctx => {
      if (typeof ctx.body?.email !== 'string') return
      if (ctx.path === '/sign-in/email' && (await overLimit(emailKey('sign-in', ctx.body.email), 20, 900)))
        throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many tries. Wait 15 minutes, then try again.' })
      if (ctx.path !== '/request-password-reset') return
      if (!mailReady()) throw new APIError('SERVICE_UNAVAILABLE', { message: 'Orby can’t send emails yet, so the link can’t be sent.' })
      if (await overLimit(emailKey('reset', ctx.body.email), 5, 3600))
        throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many links asked for. Wait an hour, then try again.' })
    }),
  },
  plugins: [nextCookies()], // must stay last
})
