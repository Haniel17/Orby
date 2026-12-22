# Orby

Orby is a personal finance and planner app for Indian Gen Z users: accounts and spending, fixed monthly
commitments and debts, a safe-to-spend figure for the period, a small investments view, and a day planner.
Each person's data is saved to their account (Neon Postgres) and kept on the device too, so it opens offline.

## Scripts

- `npm run dev` starts the development server on http://localhost:3000
- `npm run build` creates a production build
- `npm start` serves the production build
- `npm run lint` runs ESLint
- `npm test` runs the Vitest suite
- `npm run test:e2e` runs the browser tests in `e2e/` against the last `npm run build`. They need an empty Postgres on this
  machine: `docker run --rm -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=orby postgres:17`
- `npx tsc --noEmit` type-checks the project

## Changing the database

`db/schema.ts` says what the database looks like and `db/migrations/` holds every change to it, in order. To change it:

1. Edit `db/schema.ts`.
2. Run `npm run db:change -- --name what-changed` and read the new file in `db/migrations/`. Never edit one already released.
3. Commit both. The production release applies the change just before the new version goes live; Preview builds never do.

The old version keeps running until then, so only add things in one release. Remove or rename in a later one, once
nothing uses the old name.

## Error alerts

Errors go to Sentry when `NEXT_PUBLIC_SENTRY_DSN` is set; without it nothing is sent. `SENTRY_ORG`, `SENTRY_PROJECT` and
`SENTRY_AUTH_TOKEN` (build only) let Sentry show the original code. `src/lib/errors.ts` decides what a report may contain:
never who someone is or what they entered.

## Stack

Next.js (App Router) with React and TypeScript, styled with Tailwind CSS v4, tested with Vitest and
Playwright. GitHub runs every check on each push (`.github/workflows/checks.yml`).
