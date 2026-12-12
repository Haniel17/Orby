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

// The due date of a commitment inside the current period, as UTC midnight ms.
export function commitmentDue(c: FixedCommitment, today: Date, payday: number): number | undefined {
  const start = periodStart(today, payday)
  const end = nextPayday(today, payday).getTime()
  const startDate = new Date(start)
  // The period can span two calendar months, so try the start month and the next two.
  return [0, 1, 2].map(o => dayOf(startDate.getUTCFullYear(), startDate.getUTCMonth() + o, c.dueDay)).find(d => d >= start && d < end)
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
    const due = commitmentDue(c, today, state.payday)
    if (due !== undefined) push({ id: c.id, name: c.name, amount: c.amount, kind: 'commitment', due })
  }

  // Debts are only tracked when the debts module is on.
  for (const d of state.modules.debts ? state.debts : []) {
    for (const offset of [0, 1]) {
      const due = dayOf(y, m + offset, d.dueDay)
      if (due >= t && due < end) push({ id: d.id, name: d.name, amount: d.monthlyDue, kind: 'debt', due })
    }
  }

  dues.sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? -1 : 1))
  return dues.slice(0, limit)
}
