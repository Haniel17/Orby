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
