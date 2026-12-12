# Orby Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working, responsive Orby web app frontend (Home, Finance, Investments, Planner, Menu) with all seven themes, running on realistic sample data in the browser, shaped so the backend can replace the data layer later without touching the screens.

**Architecture:** One Next.js App Router project. All money and schedule maths lives in pure, tested functions under `src/lib`. Screens read and change data only through one client store (`useOrby()`), seeded from sample data and saved to localStorage; the backend phase swaps the store's internals for API calls. Themes are CSS custom properties keyed by `data-theme` on `<html>`, applied before first paint.

**Tech Stack:** Next.js (latest, App Router), React, TypeScript, Tailwind CSS v4, lucide-react (icons), Vitest. Charts are hand-written SVG, no chart library. Node 24.

**Spec:** `docs/superpowers/specs/2026-12-13-orby-design.md`

## Brief (the user's request, sharpened)

Build the Orby web app frontend only, from the design doc: the four reference layouts (Home dashboard, Finance card carousel, Investments managed-investing, Planner weekly schedule), coloured by the active theme. Phone gets a bottom navbar (Finance, Planner, Home, Invest, Menu); tablet and laptop get a side menu with the same items. Every interaction that does not need a server works for real against sample data: add expense with the "pay from" card picker, confirm a fixed expense as paid with one tap, theme switching, profile picture, Today/Week/Month planner views. Out of scope this phase: backend, sign-in, email reminders, live prices, the public website. Read `node_modules/next/dist/docs/` before writing Next.js code.

## Global Constraints

- Stack: Next.js (React), TypeScript, Postgres later, Vercel. No backend code in this phase.
- Money is integer minor units: INR in paise, USD in cents. Never floating point for stored amounts.
- Indian stocks shown in INR; US stocks shown in USD; net worth in INR with the USD→INR rate and its date shown beside it.
- Net worth = accounts + fixed deposits + Indian stocks + US stocks (converted) + mutual funds − debts. Shown at the top of Finance.
- Safe to spend = total account balance − unpaid fixed commitments − debt dues before next payday − savings set-aside. Investments excluded. Period: today until next payday.
- Fixed expenses: paying account chosen at setup; one-tap confirm when due; account changeable for that month.
- Every expense asks which account pays, pre-selecting the account last used for that category.
- Accounts show nickname and last 4 digits only.
- Phone navbar order: Finance, Planner, Home, Invest, Menu. Breakpoint: below 768px is phone layout.
- Themes: `default`, `her`, `professional`, `f1`, `midnight`, `ocean`, `sunrise`. Active theme colours on every page; reference images set layout only. Default = dark charcoal, pastel accents (blush, sage, butter yellow, lilac), large rounded cards, light gradient header.
- F1 theme: start lights, checkered strip, uppercase labels; a plain label beside every themed word ("Pit stop · Reminder"). No F1 logos, team names or fonts.
- Animations respect `prefers-reduced-motion`.
- No investment advice or buy/sell wording anywhere.
- Copy is sentence case, plain English.

## Review Focus

1. A stored theme id that no longer exists, or corrupt localStorage, must fall back to `default` and sample data without a crash. (Tests in Tasks 3 and 4.)
2. A payment larger than the chosen account's balance must show a warning before saving, and still allow saving. (Test in Task 2, UI in Task 7.)
3. A profile picture that is not an image or is over 2 MB must be refused with a clear message; no picture shows initials. (Task 9.)
4. Amounts with paise (₹45.50) must display exactly and sum without drift. (Test in Task 2.)
5. Long account nicknames and seven-digit rupee amounts must not overflow a 375px-wide phone. (Check in Task 10.)

---

## File structure

```
src/lib/types.ts          domain types
src/lib/money.ts          formatting, balances, net worth, safe to spend
src/lib/schedule.ts       work-schedule expansion
src/lib/themes.ts         theme ids and labels
src/lib/sample-data.ts    seed data
src/lib/store.tsx         OrbyProvider + useOrby()
src/app/globals.css       Tailwind + token mapping
src/app/themes.css        one [data-theme] block per theme
src/app/layout.tsx        html, no-flash theme script, providers
src/app/page.tsx          redirects to /home
src/app/(app)/layout.tsx  responsive shell (side menu / bottom navbar)
src/app/(app)/{home,finance,investments,planner,menu}/page.tsx
src/components/           nav, charts (line, donut, bars), account-carousel,
                          add-expense-sheet, avatar, money (Amount)
tests/                    vitest files mirroring src/lib
```

---

### Task 1: Scaffold

**Files:** project root, `vitest.config.ts`, `.gitignore`

- [ ] **Step 1:** In the project folder, run `npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes` (keeps existing `docs/`).
- [ ] **Step 2:** `npm i lucide-react` and `npm i -D vitest`. Add script `"test": "vitest run"`. `vitest.config.ts` sets the `@` alias to `src`.
- [ ] **Step 3:** Run `npm run build`. Expected: build succeeds.
- [ ] **Step 4:** `git init`, commit "scaffold Next.js app".

### Task 2: Money domain

**Files:** Create `src/lib/types.ts`, `src/lib/money.ts`; Test `tests/money.test.ts`

**Interfaces — Produces:**
- Types: `Account {id; name; nickname; last4?; kind: 'bank'|'cash'; openingBalance: number}`; `Category = 'petrol'|'food'|'going-out'|'shopping'|'travel'|'rent'|'subscriptions'|'salary'|'extra-income'|'other'`; `Transaction {id; date: string /*YYYY-MM-DD*/; amount: number /*positive paise*/; type: 'expense'|'income'|'transfer'; accountId; toAccountId?; category: Category; note?; litres?: number}`; `FixedCommitment {id; name; group: 'rent'|'travel'|'subscriptions'; amount; dueDay: number; accountId; paid: Record<string /*YYYY-MM*/, string /*accountId*/>}`; `Debt {id; kind: 'loan'|'credit-card'|'emi'; name; owed; monthlyDue; dueDay}`; `Holding {id; kind: 'in-stock'|'us-stock'|'mutual-fund'; symbol; name; quantity: number; buyPrice: number; price: number; priceDate: string; history: number[] /*daily values, minor units*/}` (in-stock and mutual-fund in paise, us-stock in cents); `FixedDeposit {id; bank; principal; ratePct: number; startDate; maturityDate}`; `Savings {mode: 'amount'|'percent'; value: number}`; plus `SchedulePattern` and `PlannerEntry` exactly as listed in Task 9's Interfaces (defined here so Task 3 can use them).
- `formatINR(paise: number): string`, `formatUSD(cents: number): string`
- `accountBalance(a: Account, txns: Transaction[]): number`
- `wouldOverdraw(a: Account, txns: Transaction[], amount: number): boolean`
- `holdingValue(h: Holding): number`
- `maturityValue(fd: FixedDeposit): number` (quarterly compounding)
- `netWorth(i: {accounts; txns; holdings; fds; debts; usdInr: number}): {total: number; parts: {accounts; fds; inStocks; usStocks; usStocksUsd; mutualFunds; debts}}` (all paise except `usStocksUsd` in cents)
- `nextPayday(today: Date, payday: number): Date`
- `safeToSpend(i: {accounts; txns; commitments; debts; savings; salary: number; today: Date; payday: number}): number`

- [ ] **Step 1: Write failing tests**

```ts
expect(formatINR(148200000)).toBe('₹14,82,000')
expect(formatINR(4550)).toBe('₹45.50')
expect(formatUSD(310000)).toBe('$3,100')
// balance: opening 100000, expense 4550, income 50000, transfer out 10000 -> 135450
expect(wouldOverdraw(acct /*balance 1000*/, [], 1001)).toBe(true)
expect(maturityValue({principal: 10000000, ratePct: 7, startDate:'2026-01-01', maturityDate:'2027-01-01'})).toBe(10718590)
// netWorth: accounts 100000, fd 50000, in-stock 2x10000, us-stock 1x1000c at 84 -> 84000, mf 30000, debt 20000
expect(r.total).toBe(100000+50000+20000+84000+30000-20000)
expect(r.parts.usStocksUsd).toBe(1000)
expect(nextPayday(new Date('2026-12-13'), 1).toISOString().slice(0,10)).toBe('2027-01-01')
expect(nextPayday(new Date('2026-12-13'), 28).toISOString().slice(0,10)).toBe('2026-12-28')
// safeToSpend: balance 500000; rent 120000 due 1st unpaid for current period; EMI 34000 due 20th; savings amount 100000 -> 246000
// paid commitment for the period is not subtracted
```

- [ ] **Step 2:** `npm test`. Expected: FAIL, functions not defined.
- [ ] **Step 3:** Implement. `formatINR` uses `Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', minimumFractionDigits: 0, maximumFractionDigits: 2})`, showing two decimals only when paise are non-zero. Period key for commitments is the `YYYY-MM` of the most recent payday on or before `today`.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "money domain".

### Task 3: Sample data and store

**Files:** Create `src/lib/sample-data.ts`, `src/lib/store.tsx`; Test `tests/store.test.ts`

**Interfaces:**
- Consumes: Task 2 types.
- Produces: `OrbyState {version: 1; profile: {name; photo?: string}; payday: number; salary: number; savings; accounts; txns; commitments; debts; holdings; fds; usdInr: {rate: number; date: string}; planner: PlannerEntry[]; schedule: SchedulePattern; modules: {debts: boolean; investments: boolean}; lastAccountByCategory: Partial<Record<Category,string>>}`; `sampleState(): OrbyState`; `loadState(raw: string | null): OrbyState` (pure; falls back to `sampleState()` on null, invalid JSON or wrong version); `OrbyProvider`; `useOrby(): {state; addExpense(i: {amount; category; accountId; note?; litres?; date?}); addIncome(i: {amount; category: 'salary'|'extra-income'; accountId}); confirmPaid(commitmentId: string, accountId: string); setPhoto(dataUrl?: string); setModule(k: 'debts'|'investments', on: boolean)}`. Storage key `orby:v1`.
- Sample data: user "Haniel", payday 1, salary ₹85,000; accounts HDFC (last4 4821), ICICI (last4 0937), Cash; commitments Rent, Metro pass (travel), Netflix, Spotify, Gym; one loan EMI and one credit card; 3 Indian stocks, 2 US stocks, 2 mutual funds, 1 FD, each holding with 365 days of history; current-month expenses across categories including petrol with litres.

- [ ] **Step 1: Failing tests:** `loadState(null)` returns version 1 state with 3 accounts; `loadState('{bad')` does not throw; `loadState(JSON.stringify({version: 0}))` returns sample. Reducer: adding a petrol expense from Cash sets `lastAccountByCategory.petrol` to Cash's id; `confirmPaid` records the period key with the chosen account and adds one expense transaction.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement with `useReducer`; export the reducer as `orbyReducer(state, action)` for testing; persist on change in an effect.
- [ ] **Step 4:** `npm test` → PASS. Commit "store and sample data".

### Task 4: Theme system

**Files:** Create `src/lib/themes.ts`, `src/app/themes.css`; Modify `src/app/globals.css`, `src/app/layout.tsx`; Test `tests/themes.test.ts`

**Interfaces — Produces:** `THEMES: {id: ThemeId; label: string; description: string}[]`; `isThemeId(x: unknown): x is ThemeId`; `useTheme(): {theme: ThemeId; setTheme(t: ThemeId)}`; storage key `orby:theme`. Tokens every theme must define: `--bg --surface --surface-2 --text --muted --accent --on-accent --pastel-1 --pastel-2 --pastel-3 --pastel-4 --danger --success --warning --border --radius-card --radius-pill --header-from --header-to`. Tailwind maps them in `@theme inline` (e.g. `bg-surface`, `text-muted`, `rounded-card`).

- [ ] **Step 1: Failing test:** read `themes.css` as text; for every id in `THEMES`, its `[data-theme="id"]` block declares every token above. `isThemeId('nope')` is false.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Write the seven blocks. Default per the spec; Her: pink and lavender, radius-card 24px, plum text; Professional: navy and grey, radius 10px; F1: #0B0B0D, red #E10600, radius 4px; Midnight, Ocean, Sunrise: my palettes. In `layout.tsx` put an inline script in `<head>` that sets `data-theme` from localStorage only if it is a known id, else `default`; add `suppressHydrationWarning` on `<html>`.
- [ ] **Step 4:** `npm test` → PASS. Commit "theme system".

### Task 5: App shell and navigation

**Files:** Create `src/app/(app)/layout.tsx`, `src/components/nav.tsx`, `src/components/avatar.tsx`, `src/components/money.tsx`; Modify `src/app/page.tsx`

**Interfaces — Produces:** `<Avatar size={number} />` (photo or initials from `profile.name`); `<Amount paise={number} />` and `<Amount cents={number} />` using Task 2 formatters with tabular numbers.

- [ ] **Step 1:** Nav items in this order: Finance `/finance`, Planner `/planner`, Home `/home`, Invest `/investments`, Menu `/menu`; lucide icons Wallet, CalendarDays, House, ChartLine, Menu. Below 768px: fixed bottom bar with safe-area padding, active item in `--accent`. From 768px: left side menu (icons only up to 1024px, icons plus labels above). F1 theme adds a checkered strip and five start lights to the shell header.
- [ ] **Step 2:** `/` redirects to `/home`. Each page sets its `<title>` ("Home · Orby").
- [ ] **Step 3:** `npm run build` passes. Commit "app shell".

### Task 6: Home dashboard (reference: dashboard)

**Files:** `src/app/(app)/home/page.tsx`, `src/components/bars.tsx`

- [ ] **Step 1:** Header with header gradient tokens: menu and search buttons, Avatar, "Welcome back, {name}". Dark pill card "Safe to spend" with `safeToSpend(...)` and "until {next payday}".
- [ ] **Step 2:** Recent income and recent expenses (this period) card; three tiles: Add expense (opens Task 7's sheet), Add income, View transactions (`/finance#transactions`).
- [ ] **Step 3:** "Where it went" category bars with percentages, using pastel tokens; "Today" (planner entries and shifts for today); "Coming up" (next 5 unpaid commitments and debt dues with days remaining).
- [ ] **Step 4:** Build passes; commit "home dashboard".

### Task 7: Finance (reference: card carousel)

**Files:** `src/app/(app)/finance/page.tsx`, `src/components/account-carousel.tsx`, `src/components/add-expense-sheet.tsx`

**Interfaces — Produces:** `<AccountCarousel accounts selectedId onSelect />` (horizontal scroll-snap; the centred card scales to 1 and others to 0.92 with a 200ms transform; reduced motion disables it). `<AddExpenseSheet open onClose defaultCategory? />` (amount, category chips with Petrol first, litres field when Petrol, pay-from carousel pre-selected from `lastAccountByCategory`, overdraw warning from `wouldOverdraw`, Save).

- [ ] **Step 1:** Net worth card at the top: total from `netWorth`, tap to expand the breakdown rows (Accounts, Fixed deposits, Indian stocks, US stocks shown as "$x · ₹y", Mutual funds, Debts in danger colour), and "USD rate 83.90 · {date}".
- [ ] **Step 2:** Total balance, quick actions (Add expense, Add income, Transfer), the carousel; selecting a card filters "Latest transactions".
- [ ] **Step 3:** "Fixed this month" list: each unpaid item has a "Mark paid" button that confirms with the set-up account, with a small "change" link to pick another account; paid items show a tick.
- [ ] **Step 4:** Analytics block with chips All / Income / Outcome / Savings, a 6-month line chart, income and outcome tiles, and "Spending is up x% on last month".
- [ ] **Step 5:** Debts section (only when `modules.debts`): loans, cards, EMIs with owed and next due.
- [ ] **Step 6:** Build passes; commit "finance".

### Task 8: Investments (reference: managed investing)

**Files:** `src/app/(app)/investments/page.tsx`, `src/components/line-chart.tsx`, `src/components/donut.tsx`

**Interfaces — Produces:** `<LineChart values={number[]} />` (SVG, scrubbable on hover/touch showing value), `<Donut slices={{label; value; token}[]} />`.

- [ ] **Step 1:** Total in INR with gain amount and %, "prices as of {date}". Range chips 1W 1M 3M YTD 1Y ALL slice the summed history.
- [ ] **Step 2:** Allocation donut: Indian stocks, US stocks, Mutual funds, Fixed deposits. Top contributors bars by gain.
- [ ] **Step 3:** Four sections listing holdings: Indian stocks in ₹, US stocks in $, mutual funds in ₹, FDs with rate, maturity date and `maturityValue`. No advice wording.
- [ ] **Step 4:** Build passes; commit "investments".

### Task 9: Planner and Menu

**Files:** Create `src/lib/schedule.ts`, `src/app/(app)/planner/page.tsx`, `src/app/(app)/menu/page.tsx`; Test `tests/schedule.test.ts`

**Interfaces — Produces:** `SchedulePattern = {kind: 'weekly'; days: number[] /*0=Sun*/; start: string; end: string} | {kind: 'rotation'; on: number; off: number; anchor: string /*YYYY-MM-DD, first on-day*/; start: string; end: string}`; `shiftsBetween(p: SchedulePattern, from: string, to: string): {date: string; start: string; end: string}[]` (inclusive dates); `PlannerEntry {id; date; start?; end?; title; kind: 'task'|'event'|'shift'|'due'; done?: boolean}`.

- [ ] **Step 1: Failing tests:** weekly Mon–Fri 09:00–18:00 over 2026-12-14..2026-12-20 gives 5 shifts, first `2026-12-14`; rotation 4 on 2 off anchored 2026-12-01 gives on-days 1–4 and 7–10 within 2026-12-01..2026-12-10.
- [ ] **Step 2:** `npm test` → FAIL; implement; → PASS.
- [ ] **Step 3:** Planner: title "Stay on top of your week", Today / Week / Month switch, Add event. Week view (≥768px): 7 columns 07:00–22:00, cards coloured by kind via pastel tokens, dashed "now" line. Phone: swipeable week strip plus a day list. Month view: grid with dots per day; tapping a day opens its day view. Shifts come from `shiftsBetween`; dues come from commitments and debts (read-only).
- [ ] **Step 4:** Menu: profile (Avatar, change photo: accept `image/*`, refuse non-images and files over 2 MB with an inline message, store as data URL, remove photo); Theme picker showing all seven with a live swatch; Work schedule summary; Modules toggles (Debts, Investments); Notifications row marked "Email reminders arrive with the backend".
- [ ] **Step 5:** Commit "planner and menu".

### Task 10: Verify

- [ ] **Step 1:** `npm test`, `npm run lint`, `npm run build`. Expected: all pass.
- [ ] **Step 2:** Run the dev server and check every page at 375×812, 768×1024 and 1440×900 in each of default, her and f1: no horizontal overflow, navbar placement correct, no theme flash on reload.
- [ ] **Step 3:** Walk the flows: add a petrol expense from Cash (balance drops, Cash pre-selected next time), mark Rent paid (safe to spend unchanged, balance drops), overdraw warning shows, bad profile photo refused, switch theme and reload.
- [ ] **Step 4:** Commit "verified frontend".
