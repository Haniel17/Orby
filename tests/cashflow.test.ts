import { describe, expect, it } from 'vitest'
import { dailySpending, lastDays, monthlyFlow, netWorthTrend } from '../src/lib/cashflow'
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

describe('tile graphs', () => {
  const today = new Date(Date.UTC(2026, 11, 14))

  it('lists the last days ending today, across a month end', () => {
    expect(lastDays(new Date(Date.UTC(2026, 11, 2)), 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02'])
  })

  it('works net worth back from today through money in and out', () => {
    const txns = [tx('2026-12-13', 500, 'expense'), tx('2026-12-14', 2000, 'income'), tx('2026-12-12', 999, 'transfer')]
    // End of the 12th: before the 13th's spend and the 14th's income.
    expect(netWorthTrend(10_000, txns, [], today, 3)).toEqual([8_500, 8_000, 10_000])
  })

  it('leaves debt payments, past and reversed entries out of the net worth history', () => {
    const pay: Transaction = { ...tx('2026-12-14', 700, 'expense'), category: 'other', note: 'Bike loan' }
    const past: Transaction = { ...tx('2026-12-14', 300, 'expense'), past: true }
    const reversed: Transaction = { ...tx('2026-12-14', 400, 'expense'), reversed: true }
    const debts = [{ name: 'Bike loan', paid: { '2026-12': 'a' } }]
    expect(netWorthTrend(5_000, [pay, past, reversed], debts, today, 2)).toEqual([5_000, 5_000])
    // The same expense with no debt paid from that account does count.
    expect(netWorthTrend(5_000, [pay], [{ name: 'Bike loan', paid: {} }], today, 2)).toEqual([5_700, 5_000])
  })

  it('totals spending per day, income and transfers left out', () => {
    const txns = [
      tx('2026-12-12', 100, 'expense'),
      tx('2026-12-12', 50, 'expense'),
      tx('2026-12-14', 80, 'expense'),
      tx('2026-12-13', 900, 'income'),
      tx('2026-12-11', 70, 'expense'),
    ]
    expect(dailySpending(txns, '2026-12-12', '2026-12-14')).toEqual([150, 0, 80])
    expect(dailySpending(txns, '2026-12-14', '2026-12-14')).toEqual([80])
  })
})
