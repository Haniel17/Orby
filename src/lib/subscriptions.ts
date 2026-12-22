import { nextOccurrence } from './money'
import type { OrbyState } from './sample-data'
import type { FixedCommitment } from './types'

const DAY_MS = 86_400_000
export const REMIND_CHOICES = [0, 1, 2, 3, 7] as const
// Subscriptions saved before reminders existed are reminded this many days ahead.
export const DEFAULT_REMIND_DAYS = 2

export interface SubscriptionInput {
  name: string
  amount: number // paise
  nextBilling: string // YYYY-MM-DD; its day of the month is the billing day from then on
  accountId: string
  remindDays: number
}

export function checkSubscription(i: SubscriptionInput, accountIds: string[]): string | null {
  if (!i.name.trim()) return 'Give it a name.'
  if (i.name.trim().length > 60) return 'Keep the name under 60 characters.'
  if (!Number.isSafeInteger(i.amount) || i.amount <= 0) return 'Enter what it costs.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.nextBilling) || Number.isNaN(Date.parse(`${i.nextBilling}T00:00:00Z`))) return 'Pick the billing date.'
  if (!accountIds.includes(i.accountId)) return 'Pick the account it is paid from.'
  if (!(REMIND_CHOICES as readonly number[]).includes(i.remindDays)) return 'Pick when to be reminded.'
  return null
}

// The months before the first bill are behind us, so this pay period never asks for them as if they were late.
const paidBefore = (next: string, accountId: string) =>
  Object.fromEntries(
    [1, 2].map(n => [
      new Date(Date.UTC(Number(next.slice(0, 4)), Number(next.slice(5, 7)) - 1 - n, 1)).toISOString().slice(0, 7),
      accountId,
    ]),
  )

export function toSubscription(id: string, i: SubscriptionInput): FixedCommitment {
  return {
    id,
    name: i.name.trim(),
    group: 'subscriptions',
    amount: i.amount,
    dueDay: Number(i.nextBilling.slice(8, 10)),
    accountId: i.accountId,
    paid: paidBefore(i.nextBilling, i.accountId),
    remindDays: i.remindDays,
  }
}

export interface Reminder {
  id: string
  name: string
  amount: number
  date: string // YYYY-MM-DD
  daysLeft: number
}

// `today` is UTC midnight for the local day. Each subscription's next billing date that is not yet marked paid and
// falls within its reminder window, soonest first.
export function subscriptionReminders(state: Pick<OrbyState, 'commitments'>, today: Date): Reminder[] {
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  return state.commitments
    .filter(c => c.group === 'subscriptions')
    .flatMap(c => {
      const next = nextOccurrence(c.dueDay, t)
      const date = new Date(next).toISOString().slice(0, 10)
      const daysLeft = Math.round((next - t) / DAY_MS)
      if (c.paid[date.slice(0, 7)] !== undefined || daysLeft > (c.remindDays ?? DEFAULT_REMIND_DAYS)) return []
      return [{ id: c.id, name: c.name, amount: c.amount, date, daysLeft }]
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name))
}

export const billsWhen = (daysLeft: number) => (daysLeft === 0 ? 'bills today' : `bills in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`)

// A payment that comes back every month at about the same price, found in the spending (an imported statement, say)
// and offered as a subscription. `key` names the payee once spelt alike, so a dismissed one stays dismissed.
export interface Repeat {
  key: string
  name: string
  amount: number // paise, the latest payment
  accountId: string
  nextBilling: string // YYYY-MM-DD, a month after the latest payment, rolled on to today or later
  times: number
  since: string // YYYY-MM-DD, the first payment in the run
}

// "NETFLIX.COM 4392" and "Netflix.com" are one payee: case, digits and punctuation set aside.
export const payeeKey = (note: string) =>
  note
    .toLowerCase()
    .replace(/[^a-z\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const addMonth = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10)
}

// `today` is YYYY-MM-DD. A run is payments 25 to 35 days apart within 10% of each other in price; it counts if it has
// three payments (two when filed under Subscriptions), the latest within the last 45 days, and the payee is not
// already a subscription or dismissed.
export function findRepeats(state: Pick<OrbyState, 'txns' | 'commitments' | 'ignoredRepeats'>, today: string): Repeat[] {
  const t = Date.parse(`${today}T00:00:00Z`)
  const taken = new Set([
    ...state.commitments.filter(c => c.group === 'subscriptions').map(c => payeeKey(c.name)),
    ...(state.ignoredRepeats ?? []),
  ])
  const byPayee = new Map<string, typeof state.txns>()
  for (const x of state.txns) {
    const key = x.type === 'expense' && !x.reversed && x.note ? payeeKey(x.note) : ''
    if (key.length < 2 || taken.has(key)) continue
    byPayee.set(key, [...(byPayee.get(key) ?? []), x])
  }
  const found: Repeat[] = []
  for (const [key, list] of byPayee) {
    const pays = [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    const latest = pays[pays.length - 1]
    // Walk back from the latest payment while each one is a month earlier at about the same price.
    let i = pays.length - 1
    while (i > 0) {
      const gap = (Date.parse(`${pays[i].date}T00:00:00Z`) - Date.parse(`${pays[i - 1].date}T00:00:00Z`)) / DAY_MS
      if (gap < 25 || gap > 35 || Math.abs(pays[i - 1].amount - latest.amount) > latest.amount * 0.1) break
      i--
    }
    const times = pays.length - i
    if (times < (latest.category === 'subscriptions' ? 2 : 3)) continue
    if ((t - Date.parse(`${latest.date}T00:00:00Z`)) / DAY_MS > 45) continue
    let nextBilling = addMonth(latest.date)
    while (nextBilling < today) nextBilling = addMonth(nextBilling)
    found.push({
      key,
      name: latest.note!.trim().slice(0, 60),
      amount: latest.amount,
      accountId: latest.accountId,
      nextBilling,
      times,
      since: pays[i].date,
    })
  }
  return found.sort((a, b) => b.amount - a.amount)
}
