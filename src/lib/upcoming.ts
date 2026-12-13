import { debtOccurrences, periodOccurrences } from './money'
import type { OrbyState } from './sample-data'

const DAY_MS = 86_400_000

export interface Due {
  id: string
  name: string
  amount: number // paise
  date: string // YYYY-MM-DD
  daysLeft: number // negative when an unpaid commitment is overdue
  kind: 'commitment' | 'debt'
}

// `today` is UTC midnight for the local day (see localToday). Unpaid commitment occurrences in the current pay
// period and unpaid debt dues from today to the next payday, each counted once (see money.ts occurrences).
export function upcomingDues(state: OrbyState, today: Date, limit = 5): Due[] {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())

  const dues: Due[] = []
  const push = (d: Omit<Due, 'daysLeft' | 'date'> & { due: number }) =>
    dues.push({
      id: d.id,
      name: d.name,
      amount: d.amount,
      kind: d.kind,
      date: new Date(d.due).toISOString().slice(0, 10),
      daysLeft: Math.round((d.due - t) / DAY_MS),
    })

  for (const c of state.commitments) {
    for (const o of periodOccurrences(c.dueDay, today, state.payday)) {
      if (c.paid[o.month] === undefined) push({ id: c.id, name: c.name, amount: c.amount, kind: 'commitment', due: o.date })
    }
  }

  // Debts are only tracked when the debts module is on.
  for (const d of state.modules.debts ? state.debts : []) {
    for (const o of debtOccurrences(d.dueDay, today, state.payday)) {
      if (d.paid?.[o.month] === undefined) push({ id: d.id, name: d.name, amount: d.monthlyDue, kind: 'debt', due: o.date })
    }
  }

  dues.sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? -1 : 1))
  return dues.slice(0, limit)
}
