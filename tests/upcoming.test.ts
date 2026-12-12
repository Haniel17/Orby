import { describe, it, expect } from 'vitest'
import { upcomingDues } from '@/lib/upcoming'
import { sampleState, type OrbyState } from '@/lib/sample-data'
import type { Debt, FixedCommitment } from '@/lib/types'

const TODAY = new Date('2026-12-13T00:00:00Z')

const commitment = (over: Partial<FixedCommitment> & Pick<FixedCommitment, 'id' | 'name' | 'dueDay'>): FixedCommitment => ({
  group: 'subscriptions',
  amount: 10000,
  accountId: 'acc-icici',
  paid: {},
  ...over,
})

const debt = (over: Partial<Debt> & Pick<Debt, 'id' | 'name' | 'dueDay'>): Debt => ({
  kind: 'loan',
  owed: 500000,
  monthlyDue: 20000,
  ...over,
})

const withItems = (commitments: FixedCommitment[], debts: Debt[] = []): OrbyState => ({
  ...sampleState(TODAY),
  payday: 1,
  commitments,
  debts,
})

describe('upcomingDues', () => {
  it('excludes a commitment already paid for this period', () => {
    const s = withItems([
      commitment({ id: 'c-paid', name: 'Rent', dueDay: 20, paid: { '2026-12': 'acc-hdfc' } }),
      commitment({ id: 'c-open', name: 'Gym', dueDay: 20 }),
    ])
    expect(upcomingDues(s, TODAY).map(d => d.name)).toEqual(['Gym'])
  })

  it('excludes a debt due on the next payday', () => {
    // Next payday is 1 Jan 2027, so a due on the 1st belongs to the next period.
    const s = withItems([], [debt({ id: 'd-jan', name: 'Car loan', dueDay: 1 }), debt({ id: 'd-15', name: 'Card', dueDay: 15 })])
    expect(upcomingDues(s, TODAY).map(d => d.name)).toEqual(['Card'])
  })

  it('sorts by date then name', () => {
    const s = withItems(
      [commitment({ id: 'c1', name: 'Zed', dueDay: 20 }), commitment({ id: 'c2', name: 'Beta', dueDay: 15 })],
      [debt({ id: 'd1', name: 'Alpha', dueDay: 15 })],
    )
    expect(upcomingDues(s, TODAY).map(d => [d.name, d.date])).toEqual([
      ['Alpha', '2026-12-15'],
      ['Beta', '2026-12-15'],
      ['Zed', '2026-12-20'],
    ])
  })

  it('reports daysLeft 0 for an item due today', () => {
    const [due] = upcomingDues(withItems([], [debt({ id: 'd', name: 'Card', dueDay: 13 })]), TODAY)
    expect(due).toMatchObject({ name: 'Card', date: '2026-12-13', daysLeft: 0, kind: 'debt' })
  })

  it('counts daysLeft and tags commitments and debts', () => {
    const due = upcomingDues(
      withItems([commitment({ id: 'c', name: 'Gym', dueDay: 16, amount: 150000 })], [debt({ id: 'd', name: 'Car loan', dueDay: 15, monthlyDue: 1200000 })]),
      TODAY,
    )
    expect(due).toEqual([
      { id: 'd', name: 'Car loan', amount: 1200000, date: '2026-12-15', daysLeft: 2, kind: 'debt' },
      { id: 'c', name: 'Gym', amount: 150000, date: '2026-12-16', daysLeft: 3, kind: 'commitment' },
    ])
  })

  it('keeps an unpaid commitment due earlier in the period, with negative daysLeft', () => {
    const [due] = upcomingDues(withItems([commitment({ id: 'c', name: 'Rent', dueDay: 1 })]), TODAY)
    expect(due).toMatchObject({ date: '2026-12-01', daysLeft: -12, kind: 'commitment' })
  })

  it('limits the list, five by default', () => {
    const cs = Array.from({ length: 7 }, (_, i) => commitment({ id: `c${i}`, name: `Item ${i}`, dueDay: 14 + i }))
    expect(upcomingDues(withItems(cs), TODAY)).toHaveLength(5)
    expect(upcomingDues(withItems(cs), TODAY, 2).map(d => d.name)).toEqual(['Item 0', 'Item 1'])
  })
})
