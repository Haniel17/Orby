import { betterAuth } from 'better-auth'
import { nextCookies } from 'better-auth/next-js'
import { Pool } from 'pg'

// One pool per server instance; Neon's pooled address does the real connection sharing.
export const db = new Pool({ connectionString: process.env.DATABASE_URL })

export const auth = betterAuth({
  database: db,
  emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // stay signed in for 30 days of no use
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  // Counted in the database so every server instance shares the limit against password guessing.
  rateLimit: { enabled: true, storage: 'database' },
  plugins: [nextCookies()], // must stay last
})
