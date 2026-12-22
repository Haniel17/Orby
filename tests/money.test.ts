import { describe, it, expect } from 'vitest'
import {
  formatINR,
  formatUSD,
  accountBalance,
  wouldOverdraw,
  holdingValue,
  maturityValue,
  netWorth,
  nextPayday,
  periodStart,
  occurrencesBetween,
  periodOccurrences,
  nextOccurrence,
  safeToSpend,
  percentShares,
  parseRupees,
  netWorthInputs,
  usdToPaise,
} from '@/lib/money'
import { summarize } from '@/lib/portfolio'
import type { Account, Debt, FixedCommitment, FixedDeposit, Holding, Transaction } from '@/lib/types'

const bank = (id: string, openingBalance: number): Account => ({
  id,
  name: 'HDFC Savings',
  nickname: 'Main',
  last4: '4821',
  kind: 'bank',
  openingBalance,
})

const holding = (over: Partial<Holding> & Pick<Holding, 'kind' | 'quantity' | 'price'>): Holding => ({
  id: 'h',
  symbol: 'SYM',
  name: 'Name',
  buyPrice: 0,
  priceDate: '2026-12-12',
  history: [],
  ...over,
})

describe('formatINR and formatUSD', () => {
  it('uses Indian digit grouping and drops empty paise', () => {
    expect(formatINR(148200000)).toBe('₹14,82,000')
  })

  it('shows exact paise when present', () => {
    expect(formatINR(4550)).toBe('₹45.50')
  })

  it('formats USD cents the same way', () => {
    expect(formatUSD(310000)).toBe('$3,100')
    expect(formatUSD(1050)).toBe('$10.50')
  })
})

describe('accountBalance and wouldOverdraw', () => {
  it('applies opening balance, expenses, income and transfers', () => {
    const a = bank('a1', 100000)
    const txns: Transaction[] = [
      { id: 't1', date: '2026-12-01', amount: 4550, type: 'expense', accountId: 'a1', category: 'food' },
      { id: 't2', date: '2026-12-02', amount: 50000, type: 'income', accountId: 'a1', category: 'salary' },
      { id: 't3', date: '2026-12-03', amount: 10000, type: 'transfer', accountId: 'a1', toAccountId: 'a2', category: 'other' },
    ]
    expect(accountBalance(a, txns)).toBe(135450)
  })

  it('adds transfers received from another account', () => {
    const txns: Transaction[] = [
      { id: 't1', date: '2026-12-01', amount: 2000, type: 'transfer', accountId: 'a2', toAccountId: 'a1', category: 'other' },
    ]
    expect(accountBalance(bank('a1', 0), txns)).toBe(2000)
  })

  it('flags a payment larger than the balance, but not one equal to it', () => {
    const acct = bank('a1', 1000)
    expect(wouldOverdraw(acct, [], 1001)).toBe(true)
    expect(wouldOverdraw(acct, [], 1000)).toBe(false)
  })
})

describe('holdingValue and maturityValue', () => {
  it('values a holding as quantity times price', () => {
    expect(holdingValue(holding({ kind: 'in-stock', quantity: 2, price: 10000 }))).toBe(20000)
  })

  it('compounds quarterly to the maturity value', () => {
    expect(
      maturityValue({ id: 'fd1', bank: 'SBI', principal: 10000000, ratePct: 7, startDate: '2026-01-01', maturityDate: '2027-01-01' } satisfies FixedDeposit),
    ).toBe(10718590)
  })
})

describe('netWorth', () => {
  it('adds assets, converts US stocks at the rate and subtracts debts', () => {
    const r = netWorth({
      accounts: [bank('a1', 100000)],
      txns: [],
      holdings: [
        holding({ id: 'h1', kind: 'in-stock', quantity: 2, price: 10000 }),
        holding({ id: 'h2', kind: 'us-stock', quantity: 1, price: 1000 }),
        holding({ id: 'h3', kind: 'mutual-fund', quantity: 1, price: 30000 }),
      ],
      fds: [{ id: 'fd1', bank: 'SBI', principal: 50000, ratePct: 7, startDate: '2026-01-01', maturityDate: '2027-01-01' }],
      debts: [{ id: 'd1', kind: 'credit-card', name: 'Card', owed: 20000, monthlyDue: 2000, dueDay: 15 }],
      usdInr: 84,
    })
    expect(r.total).toBe(100000 + 50000 + 20000 + 84000 + 30000 - 20000)
    expect(r.parts.usStocksUsd).toBe(1000)
    expect(r.parts.usStocks).toBe(84000)
    expect(r.parts.debts).toBe(20000)
  })
})

describe('net worth agrees with the portfolio to the paisa', () => {
  it('converts each US holding separately, so two 1-cent holdings at 84.25 total the same in both', () => {
    const holdings = [
      holding({ id: 'a', kind: 'us-stock', quantity: 1, price: 1 }),
      holding({ id: 'b', kind: 'us-stock', quantity: 1, price: 1 }),
    ]
    const nw = netWorth({ accounts: [], txns: [], holdings, fds: [], debts: [], usdInr: 84.25 })
    const portfolio = summarize({ holdings, fds: [], usdInr: 84.25 })
    expect(nw.parts.usStocks).toBe(portfolio.byType['us-stock'].value)
    expect(nw.total).toBe(portfolio.value)
    expect(usdToPaise(1, 84.25)).toBe(84)
  })
})

describe('netWorthInputs (module gates)', () => {
  it('drops holdings and FDs when investments are off, and debts when debts are off', () => {
    const s = {
      modules: { debts: true, investments: false },
      holdings: [holding({ id: 'h', kind: 'in-stock', quantity: 1, price: 500 })],
      fds: [{ id: 'fd', bank: 'SBI', principal: 1000, ratePct: 7, startDate: '2026-01-01', maturityDate: '2027-01-01' }],
      debts: [{ id: 'd', kind: 'loan' as const, name: 'Loan', owed: 300, monthlyDue: 10, dueDay: 5 }],
    }
    const on = netWorth({ accounts: [bank('a1', 2000)], txns: [], usdInr: 84, ...netWorthInputs({ ...s, modules: { debts: true, investments: true } }) })
    const off = netWorth({ accounts: [bank('a1', 2000)], txns: [], usdInr: 84, ...netWorthInputs(s) })
    expect(on.total).toBe(2000 + 1000 + 500 - 300)
    expect(off.total).toBe(2000 - 300)
    const noDebts = netWorth({ accounts: [bank('a1', 2000)], txns: [], usdInr: 84, ...netWorthInputs({ ...s, modules: { debts: false, investments: false } }) })
    expect(noDebts.total).toBe(2000)
  })
})

describe('nextPayday', () => {
  it('returns the next payday in a later month', () => {
    expect(nextPayday(new Date('2026-12-13'), 1).toISOString().slice(0, 10)).toBe('2027-01-01')
  })

  it('returns a payday later in the same month', () => {
    expect(nextPayday(new Date('2026-12-13'), 28).toISOString().slice(0, 10)).toBe('2026-12-28')
  })

  it('moves to next month when today is the payday', () => {
    expect(nextPayday(new Date('2026-12-01'), 1).toISOString().slice(0, 10)).toBe('2027-01-01')
  })

  it('clamps a payday past the month end to the last day', () => {
    expect(nextPayday(new Date('2026-02-10'), 31).toISOString().slice(0, 10)).toBe('2026-02-28')
  })
})

describe('safeToSpend', () => {
  const today = new Date('2026-12-13')
  const rent: FixedCommitment = { id: 'c1', name: 'Rent', group: 'rent', amount: 120000, dueDay: 1, accountId: 'a1', paid: {} }
  const emi: Debt = { id: 'd1', kind: 'emi', name: 'Car loan', owed: 1000000, monthlyDue: 34000, dueDay: 20 }
  // Due 5th, earlier in this period and unpaid, so it is overdue and reserved too.
  const loan: Debt = { id: 'd2', kind: 'loan', name: 'Old loan', owed: 50000, monthlyDue: 5000, dueDay: 5 }

  it('subtracts unpaid commitments, debt dues before next payday and the amount set aside', () => {
    expect(
      safeToSpend({
        accounts: [bank('a1', 500000)],
        txns: [],
        commitments: [rent],
        debts: [emi, loan],
        savings: { mode: 'amount', value: 100000 },
        salary: 300000,
        today,
        payday: 1,
      }),
    ).toBe(241000)
  })

  it('does not subtract a commitment already paid for the period', () => {
    expect(
      safeToSpend({
        accounts: [bank('a1', 500000)],
        txns: [],
        commitments: [{ ...rent, paid: { '2026-12': 'a1' } }],
        debts: [emi],
        savings: { mode: 'amount', value: 100000 },
        salary: 300000,
        today,
        payday: 1,
      }),
    ).toBe(366000)
  })

  it('leaves out each card’s minimum balance, and the shortfall of a card below it', () => {
    const base = { txns: [], commitments: [], debts: [], savings: { mode: 'amount' as const, value: 0 }, salary: 0, today, payday: 1 }
    expect(safeToSpend({ ...base, accounts: [{ ...bank('a1', 500000), minBalance: 100000 }, bank('a2', 20000)] })).toBe(420000)
    expect(safeToSpend({ ...base, accounts: [bank('a1', 500000), { ...bank('a2', 20000), minBalance: 50000 }] })).toBe(470000)
  })

  it('sets aside a percentage of salary, rounded to whole paise', () => {
    // 10% of 100001 is 10000.1 paise, rounded to 10000.
    expect(
      safeToSpend({
        accounts: [bank('a1', 500000)],
        txns: [],
        commitments: [],
        debts: [],
        savings: { mode: 'percent', value: 10 },
        salary: 100001,
        today,
        payday: 1,
      }),
    ).toBe(490000)
  })

  it('subtracts a debt due today', () => {
    expect(
      safeToSpend({
        accounts: [bank('a1', 500000)],
        txns: [],
        commitments: [],
        debts: [emi],
        savings: { mode: 'amount', value: 0 },
        salary: 0,
        today: new Date('2026-12-20'),
        payday: 1,
      }),
    ).toBe(466000)
  })

  it('crosses December to January using the December period key', () => {
    // Today 5 Jan; period started 28 Dec (key 2026-12); next payday 28 Jan.
    // Rent unpaid for 2026-12 counts; EMI due 20 Jan counts; EMI due 20 Dec does not.
    expect(
      safeToSpend({
        accounts: [bank('a1', 500000)],
        txns: [],
        commitments: [rent],
        debts: [emi],
        savings: { mode: 'amount', value: 0 },
        salary: 0,
        today: new Date('2027-01-05'),
        payday: 28,
      }),
    ).toBe(500000 - 120000 - 34000)
  })

  it('counts a debt due on today payday once, not again on the next payday', () => {
    // Today is the payday and the EMI is due that day; the next payday's due belongs to the next period.
    expect(
      safeToSpend({
        accounts: [bank('a1', 500000)],
        txns: [],
        commitments: [],
        debts: [{ ...emi, dueDay: 28, monthlyDue: 34000 }],
        savings: { mode: 'amount', value: 0 },
        salary: 0,
        today: new Date('2026-12-28'),
        payday: 28,
      }),
    ).toBe(466000)
  })
})

describe('safeToSpend and paid debts', () => {
  it('does not reserve a debt already paid for this period', () => {
    const emi: Debt = { id: 'd1', kind: 'emi', name: 'Car loan', owed: 1000000, monthlyDue: 34000, dueDay: 20, paid: { '2026-12': 'a1' } }
    const r = safeToSpend({
      accounts: [bank('a1', 500000)],
      txns: [],
      commitments: [],
      debts: [emi],
      savings: { mode: 'amount', value: 0 },
      salary: 0,
      today: new Date('2026-12-13'),
      payday: 1,
    })
    expect(r).toBe(500000)
  })
})

describe('occurrences of a monthly due', () => {
  it('clamps the due day to a short month and keys it by its calendar month', () => {
    // Feb 2027 has 28 days, so a due on the 30th is the 28th.
    expect(occurrencesBetween(30, Date.UTC(2027, 1, 1), Date.UTC(2027, 2, 1))).toEqual([
      { month: '2027-02', date: Date.UTC(2027, 1, 28) },
    ])
  })

  it('drops an occurrence on the window end, which is exclusive', () => {
    expect(occurrencesBetween(28, Date.UTC(2026, 10, 28), Date.UTC(2026, 11, 28))).toEqual([{ month: '2026-11', date: Date.UTC(2026, 10, 28) }])
  })

  it('gives a period with two occurrences both, and a period with none an empty list', () => {
    // Payday 30 period [28 Feb, 30 Mar): Feb's clamped 28th and 29 Mar.
    expect(periodOccurrences(29, new Date('2026-03-01'), 30).map(o => o.month)).toEqual(['2026-02', '2026-03'])
    // Payday 30 period [30 Jan, 28 Feb) holds no 29th: Feb's clamped 28th falls on the exclusive end.
    expect(periodOccurrences(29, new Date('2026-02-01'), 30)).toEqual([])
  })

  it('gives the first occurrence on or after a date, for a period that has none', () => {
    expect(nextOccurrence(29, Date.UTC(2026, 1, 28))).toBe(Date.UTC(2026, 1, 28))
    expect(nextOccurrence(15, Date.UTC(2026, 1, 28))).toBe(Date.UTC(2026, 2, 15))
  })
})

describe('each monthly due belongs to exactly one pay period', () => {
  it('puts every occurrence in exactly one period, for every payday and due day over 24 months', () => {
    const from = Date.UTC(2026, 0, 1)
    const to = Date.UTC(2027, 11, 31)
    for (let payday = 1; payday <= 31; payday++) {
      for (let dueDay = 1; dueDay <= 31; dueDay++) {
        const seen = new Map<string, number>()
        // Walk the periods from the one holding 1 Jan 2026 to the last one that starts by 31 Dec 2027.
        for (let s = periodStart(new Date(from), payday); s <= to; s = nextPayday(new Date(s), payday).getTime()) {
          for (const o of occurrencesBetween(dueDay, s, nextPayday(new Date(s), payday).getTime())) {
            seen.set(o.month, (seen.get(o.month) ?? 0) + 1)
          }
        }
        for (let m = 0; m < 24; m++) {
          const month = new Date(Date.UTC(2026, m, 1)).toISOString().slice(0, 7)
          expect(seen.get(month), `payday ${payday}, due ${dueDay}, ${month}`).toBe(1)
        }
      }
    }
  })

  it('reserves a payday-31 / due-30 commitment once: never on 31 Mar, once from 30 Apr, whether paid or not', () => {
    const rent = (paid: Record<string, string>): FixedCommitment => ({ id: 'c', name: 'Rent', group: 'rent', amount: 180000, dueDay: 30, accountId: 'a1', paid })
    const base = { accounts: [bank('a1', 500000)], txns: [], debts: [], savings: { mode: 'amount' as const, value: 0 }, salary: 0, payday: 31 }
    const at = (d: string, commitments: FixedCommitment[]) => safeToSpend({ ...base, commitments, today: new Date(d) })
    // The period [30 Apr, 31 May) holds both 30 Apr and 30 May; the 30 Apr one is paid in the last two checks.
    expect(at('2026-03-31', [rent({})])).toBe(500000)
    expect(at('2026-04-30', [rent({})])).toBe(140000)
    expect(at('2026-05-01', [rent({})])).toBe(140000)
    expect(at('2026-04-30', [rent({ '2026-04': 'a1' })])).toBe(320000)
    expect(at('2026-05-01', [rent({ '2026-04': 'a1' })])).toBe(320000)
  })

  it('reserves both occurrences of a two-occurrence period, and marking one paid leaves the other', () => {
    const today = new Date('2026-03-01')
    const c = (paid: Record<string, string>): FixedCommitment => ({ id: 'c', name: 'Phone', group: 'subscriptions', amount: 10000, dueDay: 29, accountId: 'a1', paid })
    const base = { accounts: [bank('a1', 500000)], txns: [], debts: [], savings: { mode: 'amount' as const, value: 0 }, salary: 0, today, payday: 30 }
    expect(safeToSpend({ ...base, commitments: [c({})] })).toBe(480000)
    expect(safeToSpend({ ...base, commitments: [c({ '2026-02': 'a1' })] })).toBe(490000)
  })

  it('reserves a debt due earlier in the period, and a debt due in it, once each', () => {
    const debt = (dueDay: number): Debt => ({ id: `d${dueDay}`, kind: 'emi', name: 'Car', owed: 1000000, monthlyDue: 34000, dueDay })
    const reserved = (debts: Debt[]) =>
      safeToSpend({ accounts: [bank('a1', 500000)], txns: [], commitments: [], debts, savings: { mode: 'amount', value: 0 }, salary: 0, today: new Date('2026-12-13'), payday: 1 })
    expect(reserved([debt(5)])).toBe(466000)
    expect(reserved([debt(20)])).toBe(466000)
    expect(reserved([debt(5), debt(20)])).toBe(432000)
  })

  it('reserves only what is owed: nothing once owed is 0, and the balance when it is below the monthly due', () => {
    const debt = (owed: number): Debt => ({ id: 'd', kind: 'loan', name: 'Loan', owed, monthlyDue: 34000, dueDay: 20 })
    const reserved = (d: Debt) =>
      safeToSpend({ accounts: [bank('a1', 500000)], txns: [], commitments: [], debts: [d], savings: { mode: 'amount', value: 0 }, salary: 0, today: new Date('2026-12-13'), payday: 1 })
    expect(reserved(debt(0))).toBe(500000)
    expect(reserved(debt(20000))).toBe(480000)
    expect(reserved(debt(50000))).toBe(466000)
  })

  it('reserves no more than is owed across two unpaid occurrences, and only the rest once the first is paid', () => {
    // Payday 30, due 29: the period [28 Feb, 30 Mar) holds 28 Feb and 29 Mar. Owed 50000 with a 34000 due.
    const debt = (paid: Record<string, string>, owed: number): Debt => ({ id: 'd', kind: 'loan', name: 'Loan', owed, monthlyDue: 34000, dueDay: 29, paid })
    const reserved = (d: Debt) =>
      safeToSpend({ accounts: [bank('a1', 500000)], txns: [], commitments: [], debts: [d], savings: { mode: 'amount', value: 0 }, salary: 0, today: new Date('2026-03-01'), payday: 30 })
    expect(reserved(debt({}, 50000))).toBe(450000)
    expect(reserved(debt({ '2026-02': 'a1' }, 16000))).toBe(484000)
  })

  it('reserves nothing for a debt whose occurrence is already paid in the period', () => {
    const paid: Debt = { id: 'd', kind: 'emi', name: 'Car', owed: 1000000, monthlyDue: 34000, dueDay: 5, paid: { '2026-12': 'a1' } }
    expect(
      safeToSpend({ accounts: [bank('a1', 500000)], txns: [], commitments: [], debts: [paid], savings: { mode: 'amount', value: 0 }, salary: 0, today: new Date('2026-12-13'), payday: 1 }),
    ).toBe(500000)
  })
})

describe('percentShares', () => {
  it('rounds so the shares always sum to 100', () => {
    expect(percentShares([1, 1, 1])).toEqual([34, 33, 33])
    expect(percentShares([1, 2])).toEqual([33, 67])
    expect(percentShares([7, 3])).toEqual([70, 30])
    expect(percentShares([1, 1, 1, 1, 1, 1, 1]).reduce((a, b) => a + b, 0)).toBe(100)
  })

  it('returns zeros when nothing is spent', () => {
    expect(percentShares([0, 0])).toEqual([0, 0])
  })
})

describe('parseRupees', () => {
  const ok = (paise: number) => ({ ok: true, paise })

  it('converts rupee text to whole paise without float drift', () => {
    expect(parseRupees('450')).toEqual(ok(45000))
    expect(parseRupees('45.5')).toEqual(ok(4550))
    expect(parseRupees('45.50')).toEqual(ok(4550))
    expect(parseRupees('0.1')).toEqual(ok(10))
    expect(parseRupees('0.29')).toEqual(ok(29))
    expect(parseRupees('1,23,456.78')).toEqual(ok(12345678))
    expect(parseRupees('1,234')).toEqual(ok(123400))
    expect(parseRupees('123,456')).toEqual(ok(12345600))
    expect(parseRupees(' ₹ 45.50 ')).toEqual(ok(4550))
  })

  it('explains in plain English why an amount is refused', () => {
    const err = (s: string) => {
      const r = parseRupees(s)
      if (r.ok) throw new Error(`expected error for ${s}`)
      return r.error
    }
    expect(err('')).toBe('Enter an amount.')
    expect(err('0')).toBe('Enter an amount above zero.')
    expect(parseRupees('0', true)).toEqual(ok(0)) // an account may start at ₹0
    expect(parseRupees('₹0.00', true)).toEqual(ok(0))
    expect(err('0.00')).toBe('Enter an amount above zero.')
    expect(err('-5')).toBe('Enter a positive amount.')
    expect(err('4.555')).toBe('Use at most two decimal places, like 45.50.')
    expect(err('abc')).toBe('Enter the amount as a number, like 450 or 45.50.')
    expect(err('.')).toBe('Enter the amount as a number, like 450 or 45.50.')
    expect(err('1,2,3')).toBe('Check the commas in the amount, like 1,23,456 or 123,456.')
    expect(err('45,50')).toBe('Check the commas in the amount, like 1,23,456 or 123,456.')
    expect(err('1,23')).toBe('Check the commas in the amount, like 1,23,456 or 123,456.')
    expect(err('12,34')).toBe('Check the commas in the amount, like 1,23,456 or 123,456.')
    expect(err('1,2345')).toBe('Check the commas in the amount, like 1,23,456 or 123,456.')
    expect(err('9999999999999999')).toBe('That amount is too large.')
  })
})
