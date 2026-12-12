import { dayOf, nextPayday, periodKey, periodStart } from './money'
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

// `today` is UTC midnight for the local day (see localToday). Unpaid commitments for the current period
// are listed on their due date within it; debt dues are listed from today up to the next payday.
export function upcomingDues(state: OrbyState, today: Date, limit = 5): Due[] {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const start = periodStart(today, state.payday)
  const end = nextPayday(today, state.payday).getTime()
  const key = periodKey(today, state.payday)
  const startDate = new Date(start)
  const startY = startDate.getUTCFullYear()
  const startM = startDate.getUTCMonth()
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
    // The period can span two calendar months, so try the start month and the next two.
    const due = [0, 1, 2].map(o => dayOf(startY, startM + o, c.dueDay)).find(d => d >= start && d < end)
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
