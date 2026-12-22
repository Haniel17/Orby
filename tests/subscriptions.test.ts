import { describe, expect, it } from 'vitest'
import { checkSubscription, findRepeats, subscriptionReminders, toSubscription, type SubscriptionInput } from '@/lib/subscriptions'
import type { FixedCommitment } from '@/lib/types'

const today = new Date(Date.UTC(2026, 11, 13)) // 13 Dec 2026
const sub = (id: string, dueDay: number, remindDays?: number, paid: Record<string, string> = {}): FixedCommitment => ({
  id,
  name: id,
  group: 'subscriptions',
  amount: 64900,
  dueDay,
  accountId: 'a',
  paid,
  ...(remindDays === undefined ? {} : { remindDays }),
})
const input: SubscriptionInput = { name: ' Netflix ', amount: 64900, nextBilling: '2026-12-20', accountId: 'a', remindDays: 3 }

describe('subscriptionReminders', () => {
  it('reminds inside the window, soonest first, and not outside it', () => {
    const r = subscriptionReminders({ commitments: [sub('far', 20, 3), sub('soon', 15, 3), sub('today', 13, 0)] }, today)
    expect(r.map(x => [x.id, x.daysLeft, x.date])).toEqual([
      ['today', 0, '2026-12-13'],
      ['soon', 2, '2026-12-15'],
    ])
  })
  it('skips a billing already marked paid, rolls past ones to next month, and uses the default window', () => {
    expect(subscriptionReminders({ commitments: [sub('paid', 14, 3, { '2026-12': 'a' })] }, today)).toEqual([])
    expect(subscriptionReminders({ commitments: [sub('past', 10, 31)] }, today)[0].date).toBe('2027-01-10')
    expect(subscriptionReminders({ commitments: [sub('dflt', 15)] }, today)).toHaveLength(1)
    expect(subscriptionReminders({ commitments: [sub('dflt', 16)] }, today)).toHaveLength(0)
  })
  it('ignores rent and travel', () => {
    expect(subscriptionReminders({ commitments: [{ ...sub('rent', 14, 3), group: 'rent' }] }, today)).toEqual([])
  })
})

describe('checkSubscription and toSubscription', () => {
  it('accepts a good entry and stores the billing day and reminder', () => {
    expect(checkSubscription(input, ['a'])).toBeNull()
    expect(toSubscription('s1', input)).toEqual({
      id: 's1',
      name: 'Netflix',
      group: 'subscriptions',
      amount: 64900,
      dueDay: 20,
      accountId: 'a',
      paid: { '2026-11': 'a', '2026-10': 'a' }, // the months before the first bill are never asked for
      remindDays: 3,
    })
  })
  it('refuses a blank name, no amount, a bad date, an unknown account or an odd reminder', () => {
    expect(checkSubscription({ ...input, name: '  ' }, ['a'])).not.toBeNull()
    expect(checkSubscription({ ...input, amount: 0 }, ['a'])).not.toBeNull()
    expect(checkSubscription({ ...input, nextBilling: '20-12-2026' }, ['a'])).not.toBeNull()
    expect(checkSubscription(input, ['b'])).not.toBeNull()
    expect(checkSubscription({ ...input, remindDays: 5 }, ['a'])).not.toBeNull()
  })
})

describe('findRepeats', () => {
  const pay = (id: string, date: string, note: string, amount = 64900, category: 'other' | 'subscriptions' = 'other') => ({
    id,
    date,
    amount,
    type: 'expense' as const,
    accountId: 'a',
    category,
    note,
  })
  const monthly = [
    pay('1', '2026-09-05', 'NETFLIX.COM 4392'),
    pay('2', '2026-10-05', 'Netflix.com'),
    pay('3', '2026-11-05', 'netflix.com 77'),
  ]
  it('finds a monthly payment at about the same price and dates its next bill on or after today', () => {
    const [r] = findRepeats({ txns: monthly, commitments: [] }, '2026-12-13')
    expect(r).toMatchObject({ key: 'netflix com', amount: 64900, times: 3, since: '2026-09-05', nextBilling: '2027-01-05' })
  })
  it('needs three payments, or two filed under Subscriptions', () => {
    expect(findRepeats({ txns: monthly.slice(1), commitments: [] }, '2026-12-13')).toEqual([])
    const two = monthly.slice(1).map(t => ({ ...t, category: 'subscriptions' as const }))
    expect(findRepeats({ txns: two, commitments: [] }, '2026-12-13')).toHaveLength(1)
  })
  it('skips irregular gaps, big price changes, stale runs, reversed ones, existing subscriptions and dismissed payees', () => {
    const none = (txns: typeof monthly, extra = {}) => expect(findRepeats({ txns, commitments: [], ...extra }, '2026-12-13')).toEqual([])
    none(monthly.map((t, i) => ({ ...t, date: ['2026-09-05', '2026-09-20', '2026-11-05'][i] })))
    none(monthly.map((t, i) => ({ ...t, amount: i === 1 ? 99900 : t.amount })))
    expect(findRepeats({ txns: monthly, commitments: [] }, '2027-02-01')).toEqual([])
    none(monthly.map(t => ({ ...t, reversed: true as const })))
    none(monthly, { commitments: [{ ...sub('Netflix.com', 5), name: 'Netflix.com' }] })
    none(monthly, { ignoredRepeats: ['netflix com'] })
  })
})
