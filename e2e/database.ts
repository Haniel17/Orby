import { execFileSync } from 'node:child_process'

export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/orby'

// These tests create accounts, so they must never reach the real database.
if (!['localhost', '127.0.0.1'].includes(new URL(DATABASE_URL).hostname))
  throw new Error('Browser tests only run against a Postgres on this machine.')

// Applies db/migrations the way a release does, which also proves they still build a whole database from nothing.
export default function setup() {
  execFileSync('node', ['scripts/migrate.mjs'], { env: { ...process.env, VERCEL_ENV: 'production', DATABASE_URL }, stdio: 'inherit' })
}
