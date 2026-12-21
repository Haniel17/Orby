import { CATEGORY_LABEL } from './categories'
import { budgetLines } from './goals'
import { formatINR } from './money'
import type { OrbyState } from './sample-data'
import { upcomingDues } from './upcoming'

// Spending alerts: the same list shows in the bell on Home and goes out by email (reminders.ts), so both always agree.
// Each has a key that is fixed for what it is about, so an email goes out once per alert.
export interface Alert {
  key: string
  kind: 'budget' | 'bill' | 'big'
  title: string
  detail: string
  href: string
}

export const BIG_MIN = 200_000 // ₹2,000: smaller spends are never "big"
const BIG_TIMES = 3 // and at least 3× the usual spend
const HISTORY_DAYS = 90
const DAY_MS = 86_400_000

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

// `today` is UTC midnight for the person's own day (localToday on the device, zonedMinute on the server).
export function spendingAlerts(state: OrbyState, today: Date): Alert[] {
  const t = today.getTime()
  const day = iso(t)
  const txns = state.txns.filter(x => !x.reversed)
  const out: Alert[] = []

  for (const b of budgetLines(state.budgets, txns, day)) {
    if (b.ratio < 0.8) continue
    const over = b.ratio >= 1
    out.push({
      key: `budget:${b.category}:${day.slice(0, 7)}:${over ? 100 : 80}`,
      kind: 'budget',
      title: `${CATEGORY_LABEL[b.category]} ${over ? 'is over budget' : 'budget 80% used'}`,
      detail: over
        ? `${formatINR(b.spent - b.limit)} over the ${formatINR(b.limit)} limit this month`
        : `${formatINR(b.left)} left of ${formatINR(b.limit)} this month`,
      href: '/finance/budgets',
    })
  }

  // Bills and EMIs (subscriptions have their own reminders): due tomorrow, today, or already late.
  for (const d of upcomingDues(state, today, Infinity)) {
    const c = state.commitments.find(x => x.id === d.id)
    if (c?.group === 'subscriptions' || d.daysLeft > 1) continue
    out.push({
      key: `bill:${d.id}:${d.date}`,
      kind: 'bill',
      title: `${d.name} ${d.daysLeft < 0 ? 'is overdue' : d.daysLeft === 0 ? 'is due today' : 'is due tomorrow'}`,
      detail: `${formatINR(d.amount)} · ${d.kind === 'debt' ? 'EMI' : 'bill'} due ${dayFmt.format(new Date(`${d.date}T00:00:00Z`))}`,
      href: d.kind === 'debt' ? '/finance/debts' : '/finance/bills',
    })
  }

  // A big spend today or yesterday: well above what this person usually spends at once over the last 90 days.
  const since = iso(t - HISTORY_DAYS * DAY_MS)
  const recent = iso(t - DAY_MS)
  const past = txns.filter(x => x.type === 'expense' && x.date >= since && x.date < recent).map(x => x.amount)
  const usual = past.length >= 5 ? past.reduce((a, b) => a + b, 0) / past.length : 0
  if (usual > 0) {
    for (const x of txns) {
      if (x.type !== 'expense' || x.date < recent || x.date > day || x.amount < BIG_MIN || x.amount < usual * BIG_TIMES) continue
      out.push({
        key: `big:${x.id}`,
        kind: 'big',
        title: `Big spend: ${formatINR(x.amount)}`,
        detail: `${CATEGORY_LABEL[x.category]}${x.note ? ` · ${x.note}` : ''} · about ${Math.round(x.amount / usual)}× your usual`,
        href: '/finance/transactions',
      })
    }
  }
  return out
}
