import { describe, expect, it } from 'vitest'
import { checkAccountInput, toAccount } from '@/lib/accounts'
import { BANKS, bankByCode } from '@/lib/banks'
import { budgetLines, checkGoalInput, monthlyToReach, spentThisMonth } from '@/lib/goals'
import { periodOccurrences } from '@/lib/money'
import { orbyReducer, readState, sampleState } from '@/lib/store'
import { transactionsCsv, txnMatches } from '@/lib/transactions'
import type { Account, Transaction } from '@/lib/types'

const FIXED = new Date('2026-12-13T10:00:00Z')
const TODAY = '2026-12-13'

describe('banks', () => {
  it('has unique 4-letter codes and finds a bank by code', () => {
    expect(new Set(BANKS.map(b => b.code)).size).toBe(BANKS.length)
    expect(BANKS.every(b => /^[a-z]{4}$/.test(b.code))).toBe(true)
    expect(bankByCode('hdfc')?.name).toBe('HDFC Bank')
    expect(bankByCode('nope')).toBeUndefined()
  })
})

describe('adding a card', () => {
  const ok = { kind: 'bank' as const, bank: 'sbin', nickname: ' Rent ', last4: '1234', openingBalance: 0 }

  it('accepts a bank card and stores only the last 4 digits and the bank', () => {
    expect(checkAccountInput(ok)).toBeNull()
    expect(toAccount('a1', ok)).toEqual({
      id: 'a1',
      kind: 'bank',
      name: 'State Bank of India',
      nickname: 'Rent',
      bank: 'sbin',
      last4: '1234',
      openingBalance: 0,
    })
  })

  it('rejects an unknown bank, an empty name, a full card number and a negative balance', () => {
    expect(checkAccountInput({ ...ok, bank: 'zzzz' })?.field).toBe('bank')
    expect(checkAccountInput({ ...ok, nickname: '  ' })?.field).toBe('nickname')
    expect(checkAccountInput({ ...ok, last4: '4111111111111111' })?.field).toBe('last4')
    expect(checkAccountInput({ ...ok, openingBalance: -1 })?.field).toBe('openingBalance')
  })

  it('a cash account needs no bank and keeps no digits', () => {
    const cash = { kind: 'cash' as const, nickname: 'Wallet', last4: '9999', openingBalance: 500 }
    expect(checkAccountInput(cash)).toBeNull()
    expect(toAccount('c1', cash)).toEqual({ id: 'c1', kind: 'cash', name: 'Cash', nickname: 'Wallet', openingBalance: 500 })
  })

  it('the reducer adds a valid card and ignores an invalid one', () => {
    const s = sampleState(FIXED)
    const added = orbyReducer(s, { type: 'addAccount', id: 'new', entry: ok })
    expect(added.accounts.at(-1)?.bank).toBe('sbin')
    expect(orbyReducer(s, { type: 'addAccount', id: 'x', entry: { ...ok, last4: '12' } })).toBe(s)
  })

  it('sets, saves and clears a minimum balance on one card, and refuses a bad amount', () => {
    const s = sampleState(FIXED)
    const set = orbyReducer(s, { type: 'setMinBalance', id: 'acc-hdfc', amount: 1000000 })
    expect(set.accounts.map(a => a.minBalance)).toEqual([1000000, undefined, undefined])
    expect(readState(JSON.stringify(set)).state.accounts[0].minBalance).toBe(1000000)
    expect(orbyReducer(set, { type: 'setMinBalance', id: 'acc-hdfc', amount: 0 }).accounts[0].minBalance).toBeUndefined()
    expect(orbyReducer(s, { type: 'setMinBalance', id: 'acc-hdfc', amount: -1 })).toBe(s)
  })

  it('removes a holding added by hand, but never a Groww one', () => {
    const s = sampleState(FIXED)
    const removed = orbyReducer(s, { type: 'removeHolding', id: 'h-aapl' })
    expect(removed.holdings.map(h => h.id)).toEqual(s.holdings.filter(h => h.id !== 'h-aapl').map(h => h.id))
    const withGroww = { ...s, holdings: [...s.holdings, { ...s.holdings[0], id: 'groww-INFY' }] }
    expect(orbyReducer(withGroww, { type: 'removeHolding', id: 'groww-INFY' })).toBe(withGroww)
  })

  it('removing a card keeps its past entries, and nothing can be paid from it after', () => {
    const s = sampleState(FIXED)
    const removed = orbyReducer(s, { type: 'removeAccount', id: 'acc-hdfc' })
    expect(removed.accounts.some(a => a.id === 'acc-hdfc')).toBe(false)
    expect(removed.txns).toBe(s.txns)
    const today = FIXED.toISOString().slice(0, 10)
    const month = periodOccurrences(1, new Date(`${today}T00:00:00Z`), s.payday)[0].month // rent is due on the 1st
    const pay = { type: 'confirmPaid', id: 'p', today, commitmentId: 'com-rent', accountId: 'acc-hdfc', month } as const
    expect(orbyReducer(s, pay)).not.toBe(s)
    expect(orbyReducer(removed, pay)).toBe(removed)
  })
})

describe('budgets', () => {
  const tx = (date: string, amount: number, category: Transaction['category'], type: Transaction['type'] = 'expense'): Transaction => ({
    id: date + amount,
    date,
    amount,
    type,
    accountId: 'a',
    category,
  })
  const txns = [
    tx('2026-12-02', 300, 'food'),
    tx('2026-12-10', 200, 'food'),
    tx('2026-11-30', 999, 'food'),
    tx('2026-12-05', 50, 'food', 'transfer'),
  ]

  it('counts only this month’s spending, not transfers', () => {
    expect(spentThisMonth(txns, TODAY).food).toBe(500)
  })

  it('lists limited categories, most used first', () => {
    const lines = budgetLines({ food: 1000, shopping: 100 }, [...txns, tx('2026-12-03', 90, 'shopping')], TODAY)
    expect(lines.map(l => [l.category, l.left])).toEqual([
      ['shopping', 10],
      ['food', 500],
    ])
  })

  it('setBudget sets and clears a limit, and ignores income categories', () => {
    const s = sampleState(FIXED)
    expect(orbyReducer(s, { type: 'setBudget', category: 'travel', amount: 5000 }).budgets.travel).toBe(5000)
    expect(orbyReducer(s, { type: 'setBudget', category: 'food', amount: 0 }).budgets.food).toBeUndefined()
    expect(orbyReducer(s, { type: 'setBudget', category: 'salary', amount: 5000 })).toBe(s)
  })
})

describe('savings goals', () => {
  it('checks the name, target and date', () => {
    expect(checkGoalInput({ name: 'Bike', target: 100 }, TODAY)).toBeNull()
    expect(checkGoalInput({ name: '', target: 100 }, TODAY)?.field).toBe('name')
    expect(checkGoalInput({ name: 'Bike', target: 0 }, TODAY)?.field).toBe('target')
    expect(checkGoalInput({ name: 'Bike', target: 100, due: TODAY }, TODAY)?.field).toBe('due')
  })

  it('works out the monthly amount to reach a goal by its date', () => {
    expect(monthlyToReach({ id: 'g', name: 'g', target: 1200, saved: 0, due: '2027-12-01' }, TODAY)).toBe(100)
    expect(monthlyToReach({ id: 'g', name: 'g', target: 1200, saved: 0, due: '2026-12-31' }, TODAY)).toBe(1200)
    expect(monthlyToReach({ id: 'g', name: 'g', target: 1200, saved: 1200, due: '2027-12-01' }, TODAY)).toBeNull()
    expect(monthlyToReach({ id: 'g', name: 'g', target: 1200, saved: 0 }, TODAY)).toBeNull()
  })

  it('adds money, never lets the saved amount go below 0, and removes a goal', () => {
    let s = orbyReducer(sampleState(FIXED), { type: 'addGoal', id: 'g1', today: TODAY, entry: { name: 'Bike', target: 1000 } })
    s = orbyReducer(s, { type: 'moveGoalMoney', id: 'g1', amount: 300 })
    s = orbyReducer(s, { type: 'moveGoalMoney', id: 'g1', amount: -500 })
    expect(s.goals.find(g => g.id === 'g1')?.saved).toBe(0)
    expect(orbyReducer(s, { type: 'removeGoal', id: 'g1' }).goals.some(g => g.id === 'g1')).toBe(false)
  })
})

describe('saved data from before cards, budgets and goals', () => {
  it('loads with no budgets and no goals', () => {
    const s = sampleState(FIXED)
    const old: Partial<typeof s> = { ...s }
    delete old.budgets
    delete old.goals
    old.accounts = s.accounts.map(a => ({ ...a, bank: undefined }))
    const r = readState(JSON.stringify(old))
    expect(r.recovered).toBe(false)
    expect(r.state.accounts.find(a => a.id === 'acc-hdfc')?.bank).toBe('hdfc')
    expect(r.state.budgets).toEqual({})
    expect(r.state.goals).toEqual([])
  })
})

describe('transaction search and CSV', () => {
  const accounts: Account[] = [
    { id: 'a', name: 'HDFC Bank', nickname: 'Salary', last4: '4821', bank: 'hdfc', kind: 'bank', openingBalance: 0 },
    { id: 'b', name: 'Cash', nickname: 'Wallet', kind: 'cash', openingBalance: 0 },
  ]
  const t: Transaction = {
    id: '1',
    date: '2026-12-02',
    amount: 45050,
    type: 'expense',
    accountId: 'a',
    category: 'food',
    note: 'Lunch, "big"',
  }

  it('matches note, category, card nickname, bank, last 4 and amount', () => {
    for (const q of ['lunch', 'FOOD', 'salary', 'hdfc', '4821', '450', '₹450.5', '450.50', ''])
      expect(txnMatches(t, q, accounts), q).toBe(true)
    for (const q of ['wallet', '451', 'rent']) expect(txnMatches(t, q, accounts), q).toBe(false)
  })

  it('writes a header, negative spending, quoted notes and only the last 4 digits', () => {
    const lines = transactionsCsv([t], accounts).trim().split('\r\n')
    expect(lines[0]).toBe('Date,Type,Category,Amount (INR),Account,To account,Note,Litres')
    expect(lines[1]).toBe('2026-12-02,expense,Food,-450.50,Salary ••4821,,"Lunch, ""big""",')
  })

  it('never lets a note run as a spreadsheet formula', () => {
    const csv = transactionsCsv([{ ...t, note: '=HYPERLINK("x")' }], accounts)
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`)
    expect(csv).toContain(',-450.50,')
  })
})

it('a date that does not exist is refused, so the database never sees it', () => {
  for (const due of ['2027-02-31', '9999-99-99'])
    expect(checkGoalInput({ name: 'Goa', target: 100, due }, '2026-12-22')?.field).toBe('due')
  expect(checkGoalInput({ name: 'Goa', target: 100, due: '2027-02-28' }, '2026-12-22')).toBeNull()
})
