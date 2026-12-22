import { defineConfig } from 'drizzle-kit'

// No database address on purpose: drizzle-kit only writes the change files here. scripts/migrate.mjs applies them.
export default defineConfig({ dialect: 'postgresql', schema: './db/schema.ts', out: './db/migrations' })
