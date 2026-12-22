// Money is integer minor units: INR in paise, USD in cents.

export interface Account {
  id: string
  name: string
  nickname: string
  last4?: string
  bank?: string // IFSC prefix from banks.ts, for the bank's logo and name
  kind: 'bank' | 'cash'
  openingBalance: number
  minBalance?: number // paise the user keeps in it, left out of safe to spend; absent when none
}

// A savings goal: money the user has set aside towards a target, tracked here rather than moved between accounts.
export interface Goal {
  id: string
  name: string
  target: number // paise
  saved: number // paise, never below 0
  due?: string // YYYY-MM-DD
}

// Monthly spending limits by category, in paise; a category with no limit is absent.
export type Budgets = Partial<Record<Category, number>>

export type Category =
  'petrol' | 'food' | 'going-out' | 'shopping' | 'travel' | 'rent' | 'subscriptions' | 'salary' | 'extra-income' | 'other'

export interface Transaction {
  id: string
  date: string // YYYY-MM-DD
  amount: number // positive paise
  type: 'expense' | 'income' | 'transfer'
  accountId: string
  toAccountId?: string
  category: Category
  note?: string
  litres?: number
  past?: true // recorded for history only: the account's opening balance already includes it
  reversed?: true // cancelled: kept in the list, left out of balances, spending and net worth
}

export interface FixedCommitment {
  id: string
  name: string
  group: 'rent' | 'travel' | 'subscriptions'
  amount: number
  dueDay: number
  accountId: string
  paid: Record<string, string> // occurrence month (YYYY-MM of the due date) -> accountId
  remindDays?: number // subscriptions: days before billing to remind; absent means the default
}

export interface Debt {
  id: string
  kind: 'loan' | 'credit-card' | 'emi'
  name: string
  owed: number
  monthlyDue: number
  dueDay: number
  accountId?: string // the account the payment normally comes from; optional
  paid?: Record<string, string> // occurrence month (YYYY-MM of the due date) -> accountId
}

export interface Holding {
  id: string
  kind: 'in-stock' | 'us-stock' | 'mutual-fund'
  symbol: string
  name: string
  quantity: number
  buyPrice: number
  price: number
  priceDate: string
  history: number[] // daily values, minor units
}

export interface FixedDeposit {
  id: string
  bank: string
  principal: number
  ratePct: number
  startDate: string
  maturityDate: string
}

export interface Savings {
  mode: 'amount' | 'percent'
  value: number // paise when mode is 'amount'; percent of salary when 'percent'
}

export type SchedulePattern =
  | { kind: 'weekly'; days: number[]; start: string; end: string } // days: 0 = Sun
  | { kind: 'rotation'; on: number; off: number; anchor: string; start: string; end: string } // anchor: YYYY-MM-DD, first on-day

// A to-do on the Tasks page. Dates are local calendar dates; remindAt is a local date and minute.
export interface Task {
  id: string
  title: string
  done: boolean
  doneOn?: string // YYYY-MM-DD it was ticked
  createdAt: string // YYYY-MM-DD
  due?: string // YYYY-MM-DD
  remindAt?: string // YYYY-MM-DDTHH:MM
}

export interface PlannerEntry {
  id: string
  date: string
  start?: string
  end?: string
  title: string
  kind: 'task' | 'event' | 'shift' | 'due'
  done?: boolean
}
