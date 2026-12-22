import { holdingValue, localToday } from './money'
import type { Sale } from './investing'
import type { Language } from './languages'
import type { Theme } from './themes'
import type { Weigh } from './fitness'
import type { Orbit } from './orbit'
import type { Wish } from './wishlist'
import type { SplitBook } from './split'
import type {
  Account,
  Budgets,
  Category,
  Debt,
  FixedCommitment,
  FixedDeposit,
  Goal,
  Holding,
  PlannerEntry,
  Task,
  SchedulePattern,
  Savings,
  Transaction,
} from './types'

export { THEMES, type Theme } from './themes'

// Parts of the app a person can switch off. The newer ones are optional: missing means on, so older saves load unchanged.
export type ModuleKey = 'debts' | 'investments' | 'work' | 'tasks' | 'planner' | 'goals' | 'fitness' | 'wishlist' | 'orbit' | 'trail'
export type Modules = { debts: boolean; investments: boolean } & Partial<
  Record<'work' | 'tasks' | 'planner' | 'goals' | 'fitness' | 'wishlist' | 'orbit' | 'trail', boolean>
>
export const moduleOn = (modules: Modules, key: ModuleKey) => modules[key] !== false

export type AccountLock = { v: 1; salt: string; hash: string; len: number; after: number }

export interface OrbyState {
  version: 1
  profile: { name: string; photo?: string }
  payday: number
  salary: number // paise
  savings: Savings
  accounts: Account[]
  txns: Transaction[]
  commitments: FixedCommitment[]
  debts: Debt[]
  holdings: Holding[]
  fds: FixedDeposit[]
  usdInr: { rate: number; date: string }
  // Prices typed in for Groww holdings, by holding id: Groww still owns the quantity and cost.
  growwPrices?: Record<string, { price: number; date: string }>
  // Holdings sold, newest last; absent before selling existed.
  sales?: Sale[]
  // Days off from the work schedule (YYYY-MM-DD): no shift starts on them.
  holidays?: string[]
  // Daily weigh-ins, oldest first, and the weight aimed for (kg); absent before fitness existed.
  weights?: Weigh[]
  weightGoal?: number
  // The day, ideas and year kept in Orbit; absent until something is logged there.
  orbit?: Orbit
  // Payees the person said are not subscriptions (subscriptions.ts, payeeKey), so they are not offered again.
  ignoredRepeats?: string[]
  // Costs split with friends and what is owed between them; absent before splitting existed.
  split?: SplitBook
  // Things to buy, in the order added; absent before the wishlist existed.
  wishlist?: Wish[]
  // The device's IANA zone (e.g. Asia/Kolkata), so emails go out at this person's own clock time.
  timezone?: string
  // false turns reminder emails off; absent means on.
  emailReminders?: false
  // The app lock's PIN (a salted PBKDF2 hash, never the PIN), asked for on every device; absent means no lock.
  lock?: AccountLock
  planner: PlannerEntry[]
  tasks: Task[]
  budgets: Budgets
  goals: Goal[]
  schedule: SchedulePattern
  modules: Modules
  lastAccountByCategory: Partial<Record<Category, string>>
  // Set while the first setup is still to be finished ('new'), or was opened again from Settings (setup.tsx).
  setup?: 'new' | 'again'
  theme?: Theme
  language?: Language // missing = English
}

const PAYDAY = 1

// Deterministic PRNG (mulberry32) so server and client build identical history.
function prng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function seedOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

// 365 daily values in minor units; the last one is exactly endValue.
function seriesEnding(symbol: string, endValue: number): number[] {
  const rand = prng(seedOf(symbol))
  const walk: number[] = []
  let v = 1
  for (let i = 0; i < 365; i++) {
    v *= 1 + (rand() - 0.48) * 0.02
    walk.push(v)
  }
  const scale = endValue / walk[364]
  return walk.map((x, i) => (i === 364 ? endValue : Math.round(x * scale)))
}

// A new account: nothing entered yet, every total at zero. Investments come from Groww when it is connected.
export function emptyState(today: Date = localToday(), profile: OrbyState['profile'] = { name: '' }): OrbyState {
  return {
    version: 1,
    profile,
    payday: PAYDAY,
    salary: 0,
    savings: { mode: 'percent', value: 0 },
    accounts: [],
    txns: [],
    commitments: [],
    debts: [],
    holdings: [],
    fds: [],
    usdInr: { rate: 84.25, date: today.toISOString().slice(0, 10) },
    planner: [],
    tasks: [],
    schedule: { kind: 'weekly', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' },
    modules: { debts: true, investments: true },
    lastAccountByCategory: {},
    budgets: {},
    goals: [],
  }
}

// Demo data for tests and previews only; no account starts with it.
export function sampleState(today: Date = localToday()): OrbyState {
  const y = today.getUTCFullYear()
  const m = today.getUTCMonth()
  const dom = today.getUTCDate()
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  // Day n of this month, clamped to today so no sample entry is in the future.
  const on = (n: number) => iso(Date.UTC(y, m, Math.min(n, dom)))
  const ahead = (days: number) => iso(Date.UTC(y, m, dom + days))
  const todayStr = on(dom)
  // Payday 1 makes each period a calendar month, so this month is the occurrence month of Netflix's and Spotify's dues.
  const key = today.toISOString().slice(0, 7)

  const hold = (h: Omit<Holding, 'priceDate' | 'history'>): Holding => {
    const base = { ...h, priceDate: todayStr, history: [] as number[] }
    return { ...base, history: seriesEnding(h.symbol, holdingValue(base)) }
  }

  return {
    version: 1,
    profile: { name: 'Haniel' },
    payday: PAYDAY,
    salary: 8500000,
    savings: { mode: 'percent', value: 10 },
    accounts: [
      { id: 'acc-hdfc', name: 'HDFC savings', nickname: 'Salary', last4: '4821', bank: 'hdfc', kind: 'bank', openingBalance: 6000000 },
      { id: 'acc-icici', name: 'ICICI savings', nickname: 'Everyday', last4: '0937', bank: 'icic', kind: 'bank', openingBalance: 1240000 },
      { id: 'acc-cash', name: 'Cash', nickname: 'Wallet', kind: 'cash', openingBalance: 350000 },
    ],
    txns: [
      { id: 'tx-salary', date: on(PAYDAY), amount: 8500000, type: 'income', accountId: 'acc-hdfc', category: 'salary', note: 'Salary' },
      { id: 'tx-groceries', date: on(4), amount: 234075, type: 'expense', accountId: 'acc-hdfc', category: 'food', note: 'Groceries' },
      { id: 'tx-shoes', date: on(8), amount: 249900, type: 'expense', accountId: 'acc-hdfc', category: 'shopping', note: 'Shoes' },
      { id: 'tx-gift', date: on(9), amount: 75000, type: 'expense', accountId: 'acc-hdfc', category: 'other', note: 'Gift' },
      { id: 'tx-netflix', date: on(2), amount: 64900, type: 'expense', accountId: 'acc-icici', category: 'subscriptions', note: 'Netflix' },
      { id: 'tx-spotify', date: on(3), amount: 11900, type: 'expense', accountId: 'acc-icici', category: 'subscriptions', note: 'Spotify' },
      {
        id: 'tx-dinner',
        date: on(7),
        amount: 185000,
        type: 'expense',
        accountId: 'acc-icici',
        category: 'going-out',
        note: 'Dinner with friends',
      },
      { id: 'tx-lunch', date: on(11), amount: 48700, type: 'expense', accountId: 'acc-icici', category: 'food', note: 'Lunch order' },
      {
        id: 'tx-petrol-1',
        date: on(3),
        amount: 50000,
        type: 'expense',
        accountId: 'acc-cash',
        category: 'petrol',
        note: 'Petrol',
        litres: 4.76,
      },
      {
        id: 'tx-petrol-2',
        date: on(9),
        amount: 120050,
        type: 'expense',
        accountId: 'acc-cash',
        category: 'petrol',
        note: 'Petrol',
        litres: 11.43,
      },
      {
        id: 'tx-petrol-3',
        date: on(14),
        amount: 60400,
        type: 'expense',
        accountId: 'acc-cash',
        category: 'petrol',
        note: 'Petrol',
        litres: 5.75,
      },
      { id: 'tx-auto', date: on(5), amount: 18000, type: 'expense', accountId: 'acc-cash', category: 'travel', note: 'Auto to office' },
    ],
    commitments: [
      { id: 'com-rent', name: 'Rent', group: 'rent', amount: 1800000, dueDay: 1, accountId: 'acc-hdfc', paid: {} },
      { id: 'com-metro', name: 'Metro pass', group: 'travel', amount: 200000, dueDay: 3, accountId: 'acc-cash', paid: {} },
      {
        id: 'com-netflix',
        name: 'Netflix',
        group: 'subscriptions',
        amount: 64900,
        dueDay: 2,
        accountId: 'acc-icici',
        paid: { [key]: 'acc-icici' },
      },
      {
        id: 'com-spotify',
        name: 'Spotify',
        group: 'subscriptions',
        amount: 11900,
        dueDay: 3,
        accountId: 'acc-icici',
        paid: { [key]: 'acc-icici' },
      },
      { id: 'com-gym', name: 'Gym', group: 'subscriptions', amount: 150000, dueDay: 10, accountId: 'acc-hdfc', paid: {} },
    ],
    debts: [
      { id: 'debt-car', kind: 'emi', name: 'Car loan', owed: 38000000, monthlyDue: 1200000, dueDay: 15, accountId: 'acc-hdfc', paid: {} },
      {
        id: 'debt-cc',
        kind: 'credit-card',
        name: 'Credit card',
        owed: 1845000,
        monthlyDue: 185000,
        dueDay: 22,
        accountId: 'acc-icici',
        paid: {},
      },
    ],
    holdings: [
      hold({
        id: 'h-reliance',
        kind: 'in-stock',
        symbol: 'RELIANCE',
        name: 'Reliance Industries',
        quantity: 10,
        buyPrice: 245000,
        price: 289040,
      }),
      hold({ id: 'h-tcs', kind: 'in-stock', symbol: 'TCS', name: 'TCS', quantity: 4, buyPrice: 385000, price: 412075 }),
      hold({ id: 'h-infy', kind: 'in-stock', symbol: 'INFY', name: 'Infosys', quantity: 15, buyPrice: 152000, price: 161230 }),
      hold({ id: 'h-aapl', kind: 'us-stock', symbol: 'AAPL', name: 'Apple', quantity: 5, buyPrice: 18240, price: 23185 }),
      hold({ id: 'h-msft', kind: 'us-stock', symbol: 'MSFT', name: 'Microsoft', quantity: 3, buyPrice: 38000, price: 44910 }),
      hold({
        id: 'h-flexi',
        kind: 'mutual-fund',
        symbol: 'FLEXI-CAP',
        name: 'Flexi cap fund',
        quantity: 152.3412,
        buyPrice: 6240,
        price: 7815,
      }),
      hold({
        id: 'h-index',
        kind: 'mutual-fund',
        symbol: 'NIFTY-IDX',
        name: 'Index fund',
        quantity: 480.1275,
        buyPrice: 2480,
        price: 2836,
      }),
    ],
    fds: [{ id: 'fd-sbi', bank: 'SBI', principal: 10000000, ratePct: 7.1, startDate: `${y - 1}-07-01`, maturityDate: `${y + 1}-07-01` }],
    usdInr: { rate: 84.25, date: todayStr },
    planner: [
      { id: 'pl-standup', date: todayStr, start: '10:00', end: '10:15', title: 'Team standup', kind: 'event' },
      { id: 'pl-receipts', date: todayStr, title: 'Send expense receipts to finance', kind: 'task', done: false },
      { id: 'pl-dentist', date: ahead(1), start: '13:00', end: '14:00', title: 'Dentist', kind: 'event' },
      { id: 'pl-emi', date: ahead(3), title: 'Car loan EMI', kind: 'due' },
      { id: 'pl-metro', date: ahead(4), title: 'Renew metro card', kind: 'task' },
      { id: 'pl-gym', date: ahead(6), start: '18:30', end: '19:30', title: 'Gym session', kind: 'task' },
    ],
    tasks: [
      {
        id: 'task-tax',
        title: 'Upload rent receipts for tax proof',
        done: false,
        createdAt: todayStr,
        due: ahead(2),
        remindAt: `${ahead(2)}T10:00`,
      },
      { id: 'task-insurance', title: 'Compare bike insurance quotes', done: false, createdAt: todayStr },
      { id: 'task-kyc', title: 'Update KYC with the bank', done: true, createdAt: todayStr },
    ],
    schedule: { kind: 'weekly', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' },
    modules: { debts: true, investments: true },
    lastAccountByCategory: { petrol: 'acc-cash', food: 'acc-icici', 'going-out': 'acc-icici' },
    budgets: { food: 1200000, 'going-out': 600000, shopping: 800000, petrol: 400000 },
    goals: [
      { id: 'goal-goa', name: 'Trip to Goa', target: 4000000, saved: 1500000, due: ahead(120) },
      { id: 'goal-fund', name: 'Emergency fund', target: 20000000, saved: 6500000 },
    ],
  }
}
