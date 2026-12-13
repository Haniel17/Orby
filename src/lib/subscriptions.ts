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

export function toSubscription(id: string, i: SubscriptionInput): FixedCommitment {
  return {
    id,
    name: i.name.trim(),
    group: 'subscriptions',
    amount: i.amount,
    dueDay: Number(i.nextBilling.slice(8, 10)),
    accountId: i.accountId,
    paid: {},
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
