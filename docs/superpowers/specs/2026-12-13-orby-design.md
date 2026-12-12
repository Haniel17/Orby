# Orby: design

Status: draft for approval. Nothing is built yet.
Date: 2026-12-13

## 1. Intent and why

Orby is a website plus web app for working Gen Z people, used on laptop, tablet and phone. All three must be done properly.

The core need: when salary arrives, the user needs to know what is already committed (fixed expenses, debts, savings) and what is safely theirs to spend, and to be reminded about important dates by email, even when the app is closed. Time planning (daily and monthly planner) sits next to the money, because dues and plans share one calendar.

## 2. Goals, non-goals, anti-goals

Goals
- One trustworthy number: safe to spend, always derived from real entries.
- One net worth figure in rupees, shown at the top of Finance.
- Email reminders as a main feature, working with the app closed.
- Same product on phone, tablet and laptop, with a theme system.

Non-goals (for now)
- Bank connections or automatic transaction import. Fixed expenses are entered by the user.
- Native iOS or Android apps.
- Buying or selling investments, or any investment advice or suggestions.
- Team or shared accounts.

Anti-goals (a failure even if it technically works)
- Any money number that is typed in by hand instead of calculated.
- Wrong or stale figures presented as current. Prices and rates must show their date.
- Themed words that make the app hard to understand.
- Storing full bank, card or account numbers.

## 3. Constraints and decisions

Decided by the user
- One full-stack web app. Stack: Next.js (React), TypeScript, Postgres, deployed on Vercel.
- Active theme colours apply on every page. The reference designs set layout only.
- Stock prices update automatically.
- Fixed expenses: the paying account is chosen once at setup. When due, the user confirms with one tap and may change the account for that month.
- Debts, investments and each module are optional features the user can switch on or off.
- F1 theme must be detailed and still easy to understand.
- A separate Default theme, taken from the Home reference.

Calls made by the assistant (user can overrule)
- Database: Neon Postgres via Vercel. Sign-in, email sender, scheduler and market-data providers are chosen when their module is built, after checking current limits and prices.
- The financial month starts on the user's payday, configurable per user (the user never answered this).
- Her, F1-inspired and Professional are optional themes. Extras: Midnight, Ocean, Sunrise.
- Mutual funds are included in net worth.
- Safe to spend covers the period from today until the next payday.
- Savings is a fixed amount or a percentage of salary, chosen by the user.
- Bank accounts are in INR only. Only US stocks hold USD values.
- The old "daily tracker" idea is folded into the Planner (day and month views); there is no separate tracker module.

## 4. Approaches considered

| Option | Trade-off | Outcome |
|---|---|---|
| A. One full-stack Next.js app | One codebase, responsive everywhere, installable to home screen, fastest | Chosen |
| B. Separate frontend and backend | More parts to maintain; pays off only with native apps later | Rejected |
| C. Native phone apps first | Best phone feel, but laptop and tablet matter equally; slower and costlier | Rejected |

## 5. Architecture

Layers
1. Clients: public website, and the signed-in web app (responsive, installable).
2. One Next.js application: pages, API routes, budget and net-worth logic.
3. Managed services: Postgres database, sign-in, scheduler, email sender, market-data and exchange-rate feeds, private file storage for profile pictures.

Reminders flow: the scheduler runs daily (and more often near send times), the app reads due dates from every module, creates reminders, and the email sender delivers them.

Money rules
- Amounts stored as exact decimals or integer minor units, never floating point.
- Every transaction records an account and a category. Balances are derived from the ledger.
- US holdings keep their own USD values. Net worth converts to INR using a dated exchange rate shown beside the figure.
- Times stored in UTC, shown in the user's timezone.

## 6. Modules

Order and dependencies

| # | Module | Needs |
|---|---|---|
| 0 | Foundation: sign-in, database, responsive shell, email sender, scheduler | none |
| 1 | Settings and profile | 0 |
| 2 | Finance core | 0, 1 |
| 3 | Reminders | 0, 2 |
| 4 | Debts (optional) | 2, 3 |
| 5 | Investments | 2 |
| 6 | Net worth and safe to spend | 2, 4, 5 |
| 7 | Planner | 0, 1, 3 |
| 8 | Themes | 1 |
| 9 | Public website | 0, 8 |

### 0. Foundation
Sign-in and sessions, per-user data isolation (all data is private to the account), shell with bottom navbar on phone and side menu on tablet and laptop, email sender, daily scheduler.

### 1. Settings and profile
- Profile picture: upload, crop to a circle, size and type limits, stored privately, initials as fallback.
- Theme picker, work-schedule setup, notification preferences, module on/off, timezone, payday and currency settings.

### 2. Finance core
- Accounts: user adds many (bank, cash). Name, nickname, last 4 digits only, opening balance.
- Income: salary and additional income, each lands in a chosen account.
- Expense ledger: every expense asks "pay from which account", pre-selecting the account last used for that category. Categories include Petrol (quick add, optional litres and odometer for cost per trip and per km) and editable others, plus a catch-all. An "all expenses" view filters by category and date.
- Fixed commitments: Rent, Travel, Subscriptions. Entered once with amount, due day and paying account. Reserved from the start of the month, deducted when the user confirms "paid" (one tap, account changeable for that month).
- Transfers between accounts are not expenses and do not change total balance.
- Warn before a payment would take an account below zero.
- Savings: an amount set aside before spending.
- Variable budget per category, tracked against spending.

### 3. Reminders
Email reminders generated from fixed-expense due dates, EMI and card dues, FD maturity, budget use (for example 80% used), and any planner item. Default timing with per-reminder override. Must handle delivery failures and avoid duplicates. Reminder wording in the F1 theme shows a plain label beside themed words.

### 4. Debts (optional)
- Loan: lender, amount, rate, EMI, due day, remaining months. Paying an EMI asks which account.
- Credit card: limit, amount owed, statement and due dates. A card purchase raises what is owed and does not reduce a bank balance. Paying the bill is a transfer from a bank account to the card.
- Standalone EMIs behave like small loans.
- Reminders before each due date. Upcoming dues reduce safe to spend.

### 5. Investments
- Indian stocks shown in INR. US stocks shown in USD (with INR equivalent where totals combine). Mutual funds from daily NAV. Fixed deposits entered manually: bank, amount, rate, start and maturity date; Orby calculates maturity value and reminds before maturity.
- Holdings entered as symbol, quantity, buy price.
- Prices update automatically. Orby stores one value per holding per day so charts (1W, 1M, 3M, YTD, 1Y, ALL) build over time. User can type a price by hand if a feed is missing. Every price shows its date.
- Allocation donut and top contributors, as in the reference.
- Display only: no advice, no buy or sell suggestions.

### 6. Net worth and safe to spend
- Net worth = accounts + fixed deposits + Indian stocks + US stocks (converted) + mutual funds − debts. Shown in INR at the top of Finance, tap for the breakdown.
- Safe to spend = total account balance − unpaid fixed commitments − upcoming debt dues in the period − savings set-aside. Investments are excluded.
- Both are calculated, never entered.

### 7. Planner
- One set of dated entries (tasks, shifts, events, plans) shown in a day view and a month view. Tasks with no date wait in an inbox.
- Work schedule is user-defined from three parts: weekly pattern, rotating cycle (for example 4 on, 2 off), one-off changes (swap, overtime, leave). It draws into the Planner automatically.
- Finance dates appear as read-only items on the calendar.
- Any entry can carry a reminder.
- Layout: full week grid with a "now" line on tablet and laptop. Phone uses a day view with a swipeable week strip. Today, Week and Month switch. Colours mark entry type.

### 8. Themes
Built on design tokens (colours, fonts, radii, spacing). A theme is a set of token values, saved to the account, applied before first paint to avoid a flash. Every theme must pass a contrast check, and be checked on phone and laptop.
- Default: from the Home reference. Dark charcoal surfaces, pastel accents (blush, sage, butter yellow, lilac), large rounded cards, light gradient header.
- Her: soft and warm, pink and lavender, rounded corners, dark plum text for legibility.
- Professional: clean, navy and grey.
- F1-inspired: start lights, lap counter, timing tower, tyre chips, sector colours, checkered strip, carbon texture. Inspired only: no official F1 logos, team names or fonts. A plain label sits beside any themed word.
- Extras: Midnight, Ocean, Sunrise.

### 9. Public website
Landing, features, sign-up.

## 7. Navigation and screens

Phone bottom navbar: Finance, Planner, Home, Investments, Menu. Tablet and laptop: side menu with the same items.

- Finance (reference: card carousel): net worth at the top (tap for breakdown), swipeable account cards with animation, quick actions, latest-transactions sheet filtered by the selected card, analytics with All / Income / Outcome / Savings. The same card picker is used for "pay from". Animation respects reduced-motion settings.
- Home (reference: dashboard): greeting, profile picture, safe-to-spend card, quick tiles (Add expense, Add income, View transactions), category report bars, plus Today's plan and Coming up.
- Investments (reference: managed investing): total with gain, line chart and range chips, allocation donut, top contributors, recent activity.
- Planner (reference: weekly schedule): as in module 7.
- Menu: profile, theme, work schedule, notifications, module toggles, sign out. Debts live inside Finance when enabled.

Reference designs supply layout and feel only. No branding or artwork is reused.

## 8. Left to the builder

- Exact choice of sign-in library, email provider, scheduler setup, market-data and exchange-rate providers, after checking current limits, prices and terms.
- Reminder default timings and retry policy.
- Final theme palettes and the contrast checks.
- Database schema and migrations.
- Data export and account deletion.

## 9. Risks

- Reliable stock prices for Indian and US markets may have cost, delay or licence limits. Provider choice is the biggest external risk.
- Email deliverability (spam) needs sender setup and testing.
- Financial data: privacy, access control and correctness need tests around balances, net worth and safe to spend.
- Scope is several products. Build in the stated order, one module at a time.
