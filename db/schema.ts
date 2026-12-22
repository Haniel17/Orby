import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

// What Orby's Neon database (project "orby") looks like. To change it: edit this file, run `npm run db:change`, read the
// new file in db/migrations, and commit both. The next release applies it (scripts/migrate.mjs).
// Constraint names are spelled out because the live tables were made before this file, with Postgres's own names.

const at = () => timestamp({ withTimezone: true })
const made = () =>
  at()
    .default(sql`CURRENT_TIMESTAMP`)
    .notNull()
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' })

// Better Auth 1.7's five tables (its options are in src/lib/auth.ts). A Better Auth upgrade may ask for changes here.
export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique('user_email_key'),
  emailVerified: boolean().notNull(),
  image: text(),
  createdAt: made(),
  updatedAt: made(),
})

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    expiresAt: at().notNull(),
    token: text().notNull().unique('session_token_key'),
    createdAt: made(),
    updatedAt: at().notNull(),
    ipAddress: text(),
    userAgent: text(),
    userId: text().notNull(),
  },
  t => [
    index('session_userId_idx').on(t.userId),
    foreignKey({ name: 'session_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade'),
  ],
)

export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: at(),
    refreshTokenExpiresAt: at(),
    scope: text(),
    password: text(),
    createdAt: made(),
    updatedAt: at().notNull(),
  },
  t => [
    index('account_userId_idx').on(t.userId),
    foreignKey({ name: 'account_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade'),
  ],
)

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: at().notNull(),
    createdAt: made(),
    updatedAt: made(),
  },
  t => [index('verification_identifier_idx').on(t.identifier)],
)

export const rateLimit = pgTable('rateLimit', {
  id: text().primaryKey(),
  key: text().notNull().unique('rateLimit_key_key'),
  count: integer().notNull(),
  lastRequest: bigint({ mode: 'number' }).notNull(),
})

// Each person's Orby state (the JSON the app keeps on the device), checked by src/lib/saved-state.ts before it is
// written. Its transactions and pictures are in the two tables after it; src/lib/state-db.ts takes it apart and puts it
// together. `saveId` names the last save, so one sent twice counts once. Deleting the user deletes it, and everything below.
export const orbyState = pgTable(
  'orby_state',
  {
    userId: text().primaryKey(),
    state: jsonb().notNull(),
    updatedAt: made(),
    revision: bigint({ mode: 'number' }).notNull().default(1),
    saveId: text(),
  },
  t => [foreignKey({ name: 'orby_state_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade')],
)

// `n` is the transaction's place in the person's list, from 1.
export const orbyTxn = pgTable('orby_txn', { userId: text().notNull(), n: integer().notNull(), txn: jsonb().notNull() }, t => [
  primaryKey({ name: 'orby_txn_pkey', columns: [t.userId, t.n] }),
  foreignKey({ name: 'orby_txn_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade'),
])

// `id` is the SHA-256 of `data`, a small picture as a data URL (src/lib/photo.ts).
export const orbyPhoto = pgTable('orby_photo', { userId: text().notNull(), id: text().notNull(), data: text().notNull() }, t => [
  primaryKey({ name: 'orby_photo_pkey', columns: [t.userId, t.id] }),
  foreignKey({ name: 'orby_photo_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade'),
])

// Trail, the daily puzzle (src/app/api/trail/route.ts): when each person started each day's puzzle and how long they
// took to solve it (null until solved).
export const orbyTrail = pgTable(
  'orby_trail',
  {
    userId: text().notNull(),
    day: date().notNull(),
    startedAt: at().notNull().defaultNow(),
    ms: integer(),
  },
  t => [
    primaryKey({ name: 'orby_trail_pkey', columns: [t.userId, t.day] }),
    foreignKey({ name: 'orby_trail_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade'),
  ],
)

// Every person's device passkeys (Face ID, Touch ID or the device passcode), one row per device and site: the public
// half only (src/lib/passkey.ts). The name is from when only the admin page used it; it holds live data, so it was kept.
export const orbyAdminPasskey = pgTable(
  'orby_admin_passkey',
  {
    id: text().primaryKey(),
    userId: text().notNull(),
    rpId: text().notNull(),
    publicKey: bytea().notNull(),
    counter: bigint({ mode: 'number' }).notNull().default(0),
    transports: text().array(),
    createdAt: at().notNull().defaultNow(),
  },
  t => [foreignKey({ name: 'orby_admin_passkey_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade')],
)

// Reminder emails already sent (src/app/api/reminders/route.ts), one row per reminder key, so each reminder goes out
// once. Rows older than 60 days are cleared by that route.
export const orbyEmailSent = pgTable(
  'orby_email_sent',
  {
    userId: text().notNull(),
    key: text().notNull(),
    sentAt: at().notNull().defaultNow(),
  },
  t => [
    primaryKey({ name: 'orby_email_sent_pkey', columns: [t.userId, t.key] }),
    foreignKey({ name: 'orby_email_sent_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade'),
  ],
)

// Which version of the Privacy Policy and Terms each person agreed to, and when. A newer CONSENT_VERSION
// (src/lib/consent.ts) asks everyone again.
export const orbyConsent = pgTable(
  'orby_consent',
  {
    userId: text().primaryKey(),
    version: text().notNull(),
    acceptedAt: at().notNull().defaultNow(),
  },
  t => [foreignKey({ name: 'orby_consent_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade')],
)

// Accounts their owners asked to delete. The 15-minute schedule (api/reminders) erases the user row, and with it all
// their data, 7 days after the request; signing in before then offers to keep the account.
export const orbyDeletion = pgTable(
  'orby_deletion',
  {
    userId: text().primaryKey(),
    requestedAt: at().notNull().defaultNow(),
  },
  t => [foreignKey({ name: 'orby_deletion_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade')],
)

// The points leaderboard (src/lib/points-db.ts): people who chose to join, under the name they picked, and each point
// they earned. Leaving erases both. Never any amounts of money.
export const orbyLeader = pgTable(
  'orby_leader',
  {
    userId: text().primaryKey(),
    name: text().notNull(),
    showPhoto: boolean().notNull().default(false),
    joinedAt: at().notNull().defaultNow(),
  },
  t => [foreignKey({ name: 'orby_leader_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade')],
)

export const orbyPoints = pgTable(
  'orby_points',
  {
    userId: text().notNull(),
    key: text().notNull(),
    kind: text().notNull(),
    points: integer().notNull(),
    day: date().notNull(),
  },
  t => [
    primaryKey({ name: 'orby_points_pkey', columns: [t.userId, t.key] }),
    index('orby_points_day_idx').on(t.day),
    foreignKey({ name: 'orby_points_userId_fkey', columns: [t.userId], foreignColumns: [orbyLeader.userId] }).onDelete('cascade'),
  ],
)

// Goals several people save towards (src/lib/shared-goals.ts). Members see each other's short name and what each has
// put in, in paise. The token is the invite link's secret.
export const orbySharedGoal = pgTable('orby_shared_goal', {
  id: text().primaryKey(),
  name: text().notNull(),
  target: bigint({ mode: 'number' }).notNull(),
  due: date(),
  token: text().notNull().unique('orby_shared_goal_token_key'),
  createdAt: at().notNull().defaultNow(),
})

export const orbySharedMember = pgTable(
  'orby_shared_member',
  {
    goalId: text().notNull(),
    userId: text().notNull(),
    name: text().notNull(),
    saved: bigint({ mode: 'number' }).notNull().default(0),
    joinedAt: at().notNull().defaultNow(),
  },
  t => [
    primaryKey({ name: 'orby_shared_member_pkey', columns: [t.goalId, t.userId] }),
    index('orby_shared_member_userId_idx').on(t.userId),
    foreignKey({ name: 'orby_shared_member_goalId_fkey', columns: [t.goalId], foreignColumns: [orbySharedGoal.id] }).onDelete('cascade'),
    foreignKey({ name: 'orby_shared_member_userId_fkey', columns: [t.userId], foreignColumns: [user.id] }).onDelete('cascade'),
  ],
)
