import type { Transaction } from './types'

export interface MonthFlow {
  key: string // YYYY-MM
  income: number // paise
  spent: number // paise
}

// Income and spending per calendar month for the n months ending with today's, oldest first. Transfers move money, so they are left out.
export function monthlyFlow(txns: Transaction[], today: Date, n: number): MonthFlow[] {
  const keys = Array.from({ length: n }, (_, i) =>
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (n - 1 - i), 1)).toISOString().slice(0, 7),
  )
  const byKey = new Map(keys.map(key => [key, { key, income: 0, spent: 0 }]))
  for (const t of txns) {
    const m = byKey.get(t.date.slice(0, 7))
    if (!m) continue
    if (t.type === 'income') m.income += t.amount
    else if (t.type === 'expense') m.spent += t.amount
  }
  return keys.map(k => byKey.get(k)!)
}

const DAY_MS = 86_400_000
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10)

// The n calendar days ending with today, oldest first, as YYYY-MM-DD (today is UTC midnight, as localToday gives).
export function lastDays(today: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) => isoDay(today.getTime() - (n - 1 - i) * DAY_MS))
}

// Net worth at the end of each of the n days ending today, oldest first, worked back from today's total through the
// money that came in and went out. Transfers and paying a debt (cash out, debt down by the same) leave it unchanged,
// as do `past` entries (already in opening balances). Price moves of holdings are not in the history: each earlier day
// uses today's prices.
export function netWorthTrend(
  total: number,
  txns: Transaction[],
  debts: { name: string; paid?: Record<string, string> }[],
  today: Date,
  n: number,
): number[] {
  const days = lastDays(today, n)
  const debtPayment = (t: Transaction) =>
    t.category === 'other' && debts.some(d => d.name === t.note && Object.values(d.paid ?? {}).includes(t.accountId))
  const change = new Map<string, number>()
  for (const t of txns) {
    if (t.past || t.reversed || t.type === 'transfer' || debtPayment(t)) continue
    change.set(t.date, (change.get(t.date) ?? 0) + (t.type === 'income' ? t.amount : -t.amount))
  }
  const later = (d: string) => [...change].reduce((s, [day, v]) => (day > d ? s + v : s), 0)
  return days.map(d => total - later(d))
}

// Spending on each day from `from` to `to` (YYYY-MM-DD, both included), oldest first.
export function dailySpending(txns: Transaction[], from: string, to: string): number[] {
  const n = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1
  const days = Array.from({ length: Math.max(0, n) }, (_, i) => isoDay(Date.parse(from) + i * DAY_MS))
  const byDay = new Map(days.map(d => [d, 0]))
  for (const t of txns) if (t.type === 'expense' && !t.reversed && byDay.has(t.date)) byDay.set(t.date, byDay.get(t.date)! + t.amount)
  return days.map(d => byDay.get(d)!)
}
