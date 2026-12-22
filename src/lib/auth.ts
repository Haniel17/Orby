import { betterAuth } from 'better-auth'
import { isAPIError } from 'better-auth/api'
import { nextCookies } from 'better-auth/next-js'
import { Pool } from 'pg'
import { attachDatabasePool } from '@vercel/functions'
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

export const auth = betterAuth({
  database: db,
  emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
  // Reminder emails go only to confirmed addresses, so nobody can sign up with someone else's email to send them mail.
  // Signing in does not wait on it. Not awaited, so the reply time never shows whether an address has an account.
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    expiresIn: 24 * 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      if (!mailReady()) return
      void sendMail(
        user.email,
        'Confirm your email for Orby',
        `Hi ${user.name.split(/\s+/)[0] || 'there'},\n\nConfirm this address to get Orby reminders by email:\n${url}\n\nThe link works for 24 hours. If you didn't sign up for Orby, ignore this email.`,
      ).catch(e => report('verify email', e))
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
  rateLimit: { enabled: true, storage: 'database', customRules: { '/send-verification-email': { window: 60, max: 3 } } },
  plugins: [nextCookies()], // must stay last
})
