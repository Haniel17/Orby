import { describe, expect, it } from 'vitest'
import { spendingAlerts } from '@/lib/alerts'
import { emptyState, type OrbyState } from '@/lib/sample-data'
import type { Transaction } from '@/lib/types'

const TODAY = new Date('2026-12-21T00:00:00Z')
const spend = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  date,
  amount,
  type: 'expense',
  accountId: 'a',
  category: 'food',
  ...extra,
})
const base = (patch: Partial<OrbyState>): OrbyState => ({ ...emptyState(TODAY), commitments: [], debts: [], txns: [], ...patch })

describe('spending alerts', () => {
  it('warns at 80% of a budget, then when over, once per month each', () => {
    const at80 = spendingAlerts(base({ budgets: { food: 10_000_00 }, txns: [spend('1', '2026-12-05', 8_500_00)] }), TODAY)
    expect(at80.map(a => a.key)).toEqual(['budget:food:2026-12:80'])
    const over = spendingAlerts(base({ budgets: { food: 10_000_00 }, txns: [spend('1', '2026-12-05', 11_000_00)] }), TODAY)
    expect(over[0]).toMatchObject({ key: 'budget:food:2026-12:100', title: 'Food is over budget' })
    expect(spendingAlerts(base({ budgets: { food: 10_000_00 }, txns: [spend('1', '2026-12-05', 5_000_00)] }), TODAY)).toEqual([])
  })
  it('leaves out reversed entries and last month', () => {
    const s = base({
      budgets: { food: 10_000_00 },
      txns: [spend('1', '2026-12-05', 9_000_00, { reversed: true }), spend('2', '2026-11-30', 9_000_00)],
    })
    expect(spendingAlerts(s, TODAY)).toEqual([])
  })
  it('flags bills due tomorrow but not subscriptions or bills further off', () => {
    const c = (id: string, dueDay: number, group: 'rent' | 'subscriptions') => ({
      id,
      name: id,
      group,
      amount: 100_00,
      dueDay,
      accountId: 'a',
      paid: {},
    })
    const keys = spendingAlerts(
      base({ payday: 1, commitments: [c('Rent', 22, 'rent'), c('Netflix', 22, 'subscriptions'), c('Gym', 28, 'rent')] }),
      TODAY,
    ).map(a => a.key)
    expect(keys).toEqual(['bill:Rent:2026-12-22'])
  })
  it('spots a big spend against the usual, never a small one', () => {
    const usual = Array.from({ length: 10 }, (_, i) => spend(`u${i}`, `2026-11-${10 + i}`, 500_00))
    const big = spendingAlerts(base({ txns: [...usual, spend('big', '2026-12-21', 6_000_00, { note: 'Phone' })] }), TODAY)
    expect(big).toHaveLength(1)
    expect(big[0]).toMatchObject({ key: 'big:big', kind: 'big' })
    // ₹1,800 is 3.6× the usual but under the ₹2,000 floor; a week-old big spend is old news
    expect(spendingAlerts(base({ txns: [...usual, spend('s', '2026-12-21', 1_800_00)] }), TODAY)).toEqual([])
    expect(spendingAlerts(base({ txns: [...usual, spend('old', '2026-12-14', 6_000_00)] }), TODAY)).toEqual([])
  })
})
