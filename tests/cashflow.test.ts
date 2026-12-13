import { describe, expect, it } from 'vitest'
import { monthlyFlow } from '../src/lib/cashflow'
import type { Transaction } from '../src/lib/types'

const tx = (date: string, amount: number, type: Transaction['type']): Transaction => ({
  id: `${date}-${amount}`,
  date,
  amount,
  type,
  accountId: 'a',
  category: type === 'income' ? 'salary' : 'food',
})

describe('monthlyFlow', () => {
  it('sums income and spending per month, oldest first, and leaves transfers out', () => {
    const txns = [
      tx('2026-12-01', 8_500_000, 'income'),
      tx('2026-12-05', 20_000, 'expense'),
      tx('2026-12-06', 30_000, 'expense'),
      tx('2026-12-07', 99_999, 'transfer'),
      tx('2026-11-30', 10_000, 'expense'),
      tx('2026-06-15', 50_000, 'expense'), // before the window
    ]
    expect(monthlyFlow(txns, new Date(Date.UTC(2026, 11, 13)), 3)).toEqual([
      { key: '2026-10', income: 0, spent: 0 },
      { key: '2026-11', income: 0, spent: 10_000 },
      { key: '2026-12', income: 8_500_000, spent: 50_000 },
    ])
  })

  it('crosses a year boundary', () => {
    expect(monthlyFlow([], new Date(Date.UTC(2027, 0, 5)), 2).map(m => m.key)).toEqual(['2026-12', '2027-01'])
  })
})
