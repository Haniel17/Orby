import { describe, expect, it } from 'vitest'
import { checkSubscription, subscriptionReminders, toSubscription, type SubscriptionInput } from '@/lib/subscriptions'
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
      paid: {},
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
