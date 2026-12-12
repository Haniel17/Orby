import { dayOf, nextPayday, periodKey, periodStart } from './money'
import type { OrbyState } from './sample-data'
import type { FixedCommitment } from './types'

const DAY_MS = 86_400_000

export interface Due {
  id: string
  name: string
  amount: number // paise
  date: string // YYYY-MM-DD
  daysLeft: number // negative when an unpaid commitment is overdue
  kind: 'commitment' | 'debt'
}

// The commitment's due date for the current period, as UTC midnight ms: its due day in the period's start month
// (clamped to that month's length), or in the next month when that day has already passed. Always a real date, so
// Coming up, Finance and safe to spend all count the same commitments.
export function commitmentDue(c: FixedCommitment, today: Date, payday: number): number {
  const start = periodStart(today, payday)
  const startDate = new Date(start)
  const y = startDate.getUTCFullYear()
  const m = startDate.getUTCMonth()
  const sameMonth = dayOf(y, m, c.dueDay)
  return sameMonth >= start ? sameMonth : dayOf(y, m + 1, c.dueDay)
}

// `today` is UTC midnight for the local day (see localToday). Unpaid commitments for the current period
// are listed on their due date within it; debt dues are listed from today up to the next payday.
export function upcomingDues(state: OrbyState, today: Date, limit = 5): Due[] {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const end = nextPayday(today, state.payday).getTime()
  const key = periodKey(today, state.payday)
  const y = today.getUTCFullYear()
  const m = today.getUTCMonth()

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
    if (c.paid[key] !== undefined) continue
    push({ id: c.id, name: c.name, amount: c.amount, kind: 'commitment', due: commitmentDue(c, today, state.payday) })
  }

  // Debts are only tracked when the debts module is on, and a debt paid for this period is no longer due.
  for (const d of state.modules.debts ? state.debts : []) {
    if (d.paid?.[key] !== undefined) continue
    for (const offset of [0, 1]) {
      const due = dayOf(y, m + offset, d.dueDay)
      if (due >= t && due < end) push({ id: d.id, name: d.name, amount: d.monthlyDue, kind: 'debt', due })
    }
  }

  dues.sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? -1 : 1))
  return dues.slice(0, limit)
}
