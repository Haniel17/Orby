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
