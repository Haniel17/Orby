import { describe, it, expect } from 'vitest'
import { upcomingDues } from '@/lib/upcoming'
import { safeToSpend } from '@/lib/money'
import { sampleState, type OrbyState } from '@/lib/sample-data'
import type { Debt, FixedCommitment } from '@/lib/types'

const TODAY = new Date('2026-12-13T00:00:00Z')

describe('month-end due dates', () => {
  // Payday 31 on 31 Mar: the period runs 31 Mar to 30 Apr (April has no 31st), so the 30 Apr due is the next period's.
  const mar31 = new Date('2026-03-31T00:00:00Z')
  const rent: FixedCommitment = { id: 'c', name: 'Rent', group: 'rent', amount: 180000, dueDay: 30, accountId: 'acc-hdfc', paid: {} }

  it('leaves a due on the next payday out of this period, so Coming up and safe to spend both skip it', () => {
    const s = { ...withItems([rent]), payday: 31 }
    expect(upcomingDues(s, mar31)).toEqual([])
    const base = { accounts: [{ id: 'acc-hdfc', name: 'HDFC', nickname: 'Main', kind: 'bank' as const, openingBalance: 500000 }], txns: [], debts: [], savings: { mode: 'amount' as const, value: 0 }, salary: 0, today: mar31, payday: 31 }
    expect(safeToSpend({ ...base, commitments: [rent] })).toBe(500000)
  })

  it('lists it in the period that holds its date, with a day count, in Coming up and safe to spend', () => {
    const apr30 = new Date('2026-04-30T00:00:00Z')
    const s = { ...withItems([rent]), payday: 31 }
    // The period [30 Apr, 31 May) holds 30 Apr and 30 May, so the rent is due twice in it.
    expect(upcomingDues(s, apr30)).toEqual([
      { id: 'c', name: 'Rent', amount: 180000, date: '2026-04-30', daysLeft: 0, kind: 'commitment' },
      { id: 'c', name: 'Rent', amount: 180000, date: '2026-05-30', daysLeft: 30, kind: 'commitment' },
    ])
    const base = { accounts: [{ id: 'acc-hdfc', name: 'HDFC', nickname: 'Main', kind: 'bank' as const, openingBalance: 500000 }], txns: [], debts: [], savings: { mode: 'amount' as const, value: 0 }, salary: 0, today: apr30, payday: 31 }
    expect(safeToSpend({ ...base, commitments: [rent] })).toBe(500000 - 2 * 180000)
  })

  it('leaves out a debt already paid for this period', () => {
    const s = withItems([], [debt({ id: 'd', name: 'Card', dueDay: 15, paid: { '2026-12': 'acc-hdfc' } })])
    expect(upcomingDues(s, TODAY)).toEqual([])
  })
})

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

  it('lists a debt due on the period start, and not one due on the next payday', () => {
    // Period is 1 Dec to 1 Jan: the 1 Dec due is in it (overdue, unpaid); a due on 1 Jan belongs to the next period.
    const s = withItems([], [debt({ id: 'd-1', name: 'Car loan', dueDay: 1 }), debt({ id: 'd-15', name: 'Card', dueDay: 15 })])
    expect(upcomingDues(s, TODAY).map(d => [d.name, d.daysLeft])).toEqual([
      ['Car loan', -12],
      ['Card', 2],
    ])
  })

  it('lists a debt at what is owed when that is below the monthly due, and not at all once owed is 0', () => {
    const owed = (amount: number) => withItems([], [{ ...debt({ id: 'd', name: 'Loan', dueDay: 15 }), owed: amount }])
    expect(upcomingDues(owed(7000), TODAY)).toEqual([{ id: 'd', name: 'Loan', amount: 7000, date: '2026-12-15', daysLeft: 2, kind: 'debt' }])
    expect(upcomingDues(owed(0), TODAY)).toEqual([])
  })

  it('lists two unpaid occurrences of one debt at what is left of the owed amount, in order', () => {
    const s = { ...withItems([], [{ ...debt({ id: 'd', name: 'Loan', dueDay: 29 }), owed: 50000, monthlyDue: 34000 }]), payday: 30 }
    expect(upcomingDues(s, new Date('2026-03-01T00:00:00Z')).map(d => [d.date, d.amount, d.daysLeft])).toEqual([
      ['2026-02-28', 34000, -1],
      ['2026-03-29', 16000, 28],
    ])
  })

  it('lists an unpaid debt from earlier in the period as overdue, and an earlier paid one not at all', () => {
    const s = withItems([], [debt({ id: 'd', name: 'Old loan', dueDay: 5 })])
    expect(upcomingDues(s, TODAY)).toEqual([{ id: 'd', name: 'Old loan', amount: 20000, date: '2026-12-05', daysLeft: -8, kind: 'debt' }])
    const paid = withItems([], [debt({ id: 'd', name: 'Old loan', dueDay: 5, paid: { '2026-12': 'acc-hdfc' } })])
    expect(upcomingDues(paid, TODAY)).toEqual([])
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
      withItems([commitment({ id: 'c', name: 'Gym', dueDay: 16, amount: 150000 })], [debt({ id: 'd', name: 'Car loan', dueDay: 15, monthlyDue: 1200000, owed: 38000000 })]),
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

  it('ignores debts when the debts module is off', () => {
    const s = { ...withItems([], [debt({ id: 'd', name: 'Card', dueDay: 15 })]), modules: { debts: false, investments: true } }
    expect(upcomingDues(s, TODAY)).toEqual([])
  })

  it('lists an unpaid commitment from a payday-28 period as overdue', () => {
    // Period is 28 Nov to 28 Dec, so a 5th-of-month due is 5 Dec.
    const s = { ...withItems([commitment({ id: 'c', name: 'Phone', dueDay: 5 })]), payday: 28 }
    expect(upcomingDues(s, TODAY)).toEqual([
      { id: 'c', name: 'Phone', amount: 10000, date: '2026-12-05', daysLeft: -8, kind: 'commitment' },
    ])
  })

  it('clamps a month-end payday: 10 Feb with payday 31 starts the period on 31 Jan', () => {
    const feb10 = new Date('2027-02-10T00:00:00Z')
    const s = { ...withItems([commitment({ id: 'c', name: 'Rent', dueDay: 31 })], [debt({ id: 'd', name: 'Loan', dueDay: 31 })]), payday: 31 }
    // Period 31 Jan to 28 Feb: the 31 Jan rent and loan dues are in it; the loan's 28 Feb date is the next period's.
    expect(upcomingDues(s, feb10)).toEqual([
      { id: 'd', name: 'Loan', amount: 20000, date: '2027-01-31', daysLeft: -10, kind: 'debt' },
      { id: 'c', name: 'Rent', amount: 10000, date: '2027-01-31', daysLeft: -10, kind: 'commitment' },
    ])
  })

  it('lists both occurrences of a two-occurrence period, and paying one leaves the other', () => {
    // Payday 30 period [28 Feb, 30 Mar) holds Feb's clamped 28th and 29 Mar.
    const today = new Date('2026-03-01T00:00:00Z')
    const phone = (paid: Record<string, string>) => commitment({ id: 'c', name: 'Phone', dueDay: 29, paid })
    const withPayday = (cs: FixedCommitment[]) => ({ ...withItems(cs), payday: 30 })
    expect(upcomingDues(withPayday([phone({})]), today).map(d => [d.date, d.daysLeft])).toEqual([
      ['2026-02-28', -1],
      ['2026-03-29', 28],
    ])
    expect(upcomingDues(withPayday([phone({ '2026-02': 'acc-icici' })]), today).map(d => d.date)).toEqual(['2026-03-29'])
  })
})
