import { readFileSync } from 'node:fs'
import { Client } from 'pg'

export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/orby'

// These tests create accounts, so they must never reach the real database.
if (!['localhost', '127.0.0.1'].includes(new URL(DATABASE_URL).hostname))
  throw new Error('Browser tests only run against a Postgres on this machine.')

// Fills an empty database from db/schema.sql, which also proves that file still works.
export default async function setup() {
  const db = new Client({ connectionString: DATABASE_URL })
  await db.connect()
  const { rows } = await db.query(`select to_regclass('public.user') as "made"`)
  if (!rows[0].made) await db.query(readFileSync('db/schema.sql', 'utf8'))
  await db.end()
}
