-- Orby's Neon database (project "orby"). Applied by hand once; rerun only on an empty database.
-- The first five tables are Better Auth 1.7's (generated with getMigrations from src/lib/auth.ts options).

create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" boolean not null, "image" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade);
create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null);
create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null);
create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);
create index "session_userId_idx" on "session" ("userId");
create index "account_userId_idx" on "account" ("userId");
create index "verification_identifier_idx" on "verification" ("identifier");

-- Each person's whole Orby state (the same JSON the app keeps on the device), checked by src/lib/saved-state.ts
-- before it is written. Deleting the user deletes it.
create table "orby_state" ("userId" text not null primary key references "user" ("id") on delete cascade, "state" jsonb not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null, "revision" bigint not null default 1);

-- Trail, the daily puzzle (src/app/api/trail/route.ts, which also creates this table if it is missing): when each
-- person started each day's puzzle and how long they took to solve it (null until solved).
create table "orby_trail" ("userId" text not null references "user" ("id") on delete cascade, "day" date not null, "startedAt" timestamptz not null default now(), "ms" integer, primary key ("userId", "day"));

-- Every person's device passkeys (Face ID, Touch ID or the device passcode), one row per device and site: the public
-- half only. Used by the admin page (src/lib/passkey.ts, which also creates this table if missing).
-- The name is from when only the admin page used it; it holds live data, so it was kept.
create table "orby_admin_passkey" ("id" text not null primary key, "userId" text not null references "user" ("id") on delete cascade, "rpId" text not null, "publicKey" bytea not null, "counter" bigint not null default 0, "transports" text[], "createdAt" timestamptz not null default now());

-- Reminder emails already sent (src/app/api/reminders/route.ts, which also creates this table if missing), one row per
-- reminder key, so each reminder goes out once. Rows older than 60 days are cleared by that route.
create table "orby_email_sent" ("userId" text not null references "user" ("id") on delete cascade, "key" text not null, "sentAt" timestamptz not null default now(), primary key ("userId", "key"));

-- Which version of the Privacy Policy and Terms each person agreed to, and when (src/lib/privacy.ts, which also
-- creates these tables if missing). A newer CONSENT_VERSION (src/lib/consent.ts) asks everyone again.
create table "orby_consent" ("userId" text not null primary key references "user" ("id") on delete cascade, "version" text not null, "acceptedAt" timestamptz not null default now());

-- Accounts their owners asked to delete. The 15-minute schedule (api/reminders) erases the user row, and with it all
-- their data, 7 days after the request; signing in before then offers to keep the account.
create table "orby_deletion" ("userId" text not null primary key references "user" ("id") on delete cascade, "requestedAt" timestamptz not null default now());

-- The points leaderboard (src/lib/points-db.ts, which also creates these tables if missing): people who chose to join,
-- under the name they picked, and each point they earned. Leaving erases both. Never any amounts of money.
create table "orby_leader" ("userId" text not null primary key references "user" ("id") on delete cascade, "name" text not null, "showPhoto" boolean not null default false, "joinedAt" timestamptz not null default now());
create table "orby_points" ("userId" text not null references "orby_leader" ("userId") on delete cascade, "key" text not null, "kind" text not null, "points" integer not null, "day" date not null, primary key ("userId", "key"));
create index "orby_points_day_idx" on "orby_points" ("day");

-- Goals several people save towards (src/lib/shared-goals.ts, which also creates these tables if missing). Members see
-- each other's short name and what each has put in, in paise. The token is the invite link's secret.
create table "orby_shared_goal" ("id" text not null primary key, "name" text not null, "target" bigint not null, "due" date, "token" text not null unique, "createdAt" timestamptz not null default now());
create table "orby_shared_member" ("goalId" text not null references "orby_shared_goal" ("id") on delete cascade, "userId" text not null references "user" ("id") on delete cascade, "name" text not null, "saved" bigint not null default 0, "joinedAt" timestamptz not null default now(), primary key ("goalId", "userId"));
create index "orby_shared_member_userId_idx" on "orby_shared_member" ("userId");
