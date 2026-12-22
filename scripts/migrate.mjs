import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Client } from 'pg'

// The last part of `npm run build`: applies the changes in db/migrations that the database has not had yet, in order,
// all or nothing. Only a production release may change it: Preview builds share the same database.
if (process.env.VERCEL_ENV === 'production') {
  // Neon's pooled address shares connections between queries, which would lose the lock and the time limit below.
  const client = new Client({ connectionString: process.env.DATABASE_URL.replace('-pooler.', '.') })
  await client.connect()
  try {
    await client.query('select pg_advisory_lock(20261222)') // two releases at once take turns
    await client.query(`set lock_timeout = '10s'`) // fail rather than hold up everyone using the app
    await migrate(drizzle(client), { migrationsFolder: 'db/migrations' })
  } finally {
    await client.end()
  }
  console.log('Database is up to date.')
}
