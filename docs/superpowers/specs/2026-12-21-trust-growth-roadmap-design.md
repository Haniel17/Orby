# Orby: trust, money helpers, social and languages (design)

Approved in chat on 2026-12-21 ("Start with it").

## Intent
Make Orby something people open every day and trust with their money, ready for real users in India.

## Goals (shipped in this order, each checked before the next)
1. **Trust**: Privacy and Terms pages; consent at sign-up and on next open for existing accounts (DPDP Act wording);
   download all my data (JSON backup) and one-tap restore; delete my account with a 7-day undo; cookie-free usage
   stats (Vercel Web Analytics: page views only, no amounts, names or emails).
2. **Spending alerts**: in-app notices + email (budget 80% / 100%, bill due tomorrow, big single spend).
3. **SMS paste and receipt photo**: both fill the add-expense form, always confirmed by the person; receipt text read
   on the device; only last 4 digits of any number kept.
4. **Shared goals**: invite friends by link; members add contributions; others see only the goal and progress.
5. **Leaderboard**: opt-in, display name + avatar; points from activity only (daily logging and streaks, tasks,
   workouts, staying in budget, goal milestones), never from money amounts; weekly + all-time boards, podium, levels,
   "N points behind #k" nudge; points counted on the server with daily caps.
6. **Languages**: Hindi first, then Tamil, Telugu, Bengali, Marathi; picker in Settings.

## Non-goals / anti-goals
- No ranking or display of anyone's money. No ads, no selling data, no tracking cookies.
- No reading SMS in the background: a website cannot, and Google Play refuses SMS access for non-SMS apps.
  (Decided: paste or share the bank's text.)
- Nothing is saved from a receipt or SMS without the person confirming it.

## Constraints
- Amounts in whole paise/cents. Never store full card/account numbers. No investment advice.
- New tables follow the existing pattern: `create table if not exists` on first use, also listed in db/schema.sql,
  `references "user" ("id") on delete cascade`.
- The policy pages are plain-language summaries, not legal advice; a grievance contact address must be set by the owner.

## Approaches considered
- Account deletion: immediate (simple, no undo) vs **7-day undo via a pending table purged by the existing
  15-minute schedule** (chosen: protects against mistakes and stolen sessions, no new infrastructure).
- Backup format: CSV (lossy) vs **the app's own state JSON, validated with the same check used on load** (chosen).
- Analytics: self-built events vs **Vercel Web Analytics** (chosen: cookie-free, no personal data, no extra service).

## Left to the builder
Copy wording, layout within the existing cream/pastel look, exact animation timings.
