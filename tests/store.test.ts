import { describe, it, expect, vi, afterEach } from 'vitest'
import { loadState, newId, orbyReducer, orbyStoreReducer, sampleState } from '@/lib/store'
import { accountBalance, holdingValue, localToday } from '@/lib/money'

const FIXED = new Date('2026-12-13T10:00:00Z')

describe('localToday', () => {
  it('returns the local calendar date as UTC midnight', () => {
    // Built from local components, so the test passes in any machine zone.
    expect(localToday(new Date(2027, 0, 1, 1, 30)).toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })
})

describe('loadState shape checks', () => {
  it('falls back to sample when a transaction has a non-numeric amount', () => {
    const s = sampleState(FIXED)
    const bad = { ...s, profile: { name: 'Other' }, txns: [{ ...s.txns[0], amount: 'lots' }] }
    const loaded = loadState(JSON.stringify(bad))
    expect(loaded.profile.name).toBe('Haniel')
    expect(loaded.txns.some(t => t.amount === ('lots' as unknown))).toBe(false)
  })

  it('falls back to sample on a holding without history, a bad date, or a bad schedule', () => {
    const s = sampleState(FIXED)
    const noHistory = { ...s.holdings[0], history: undefined }
    const cases = [
      { ...s, profile: { name: 'Other' }, holdings: [noHistory] },
      { ...s, profile: { name: 'Other' }, txns: [{ ...s.txns[0], date: '2026/12/01' }] },
      { ...s, profile: { name: 'Other' }, schedule: { kind: 'monthly' } },
    ]
    for (const bad of cases) {
      expect(loadState(JSON.stringify(bad)).profile.name).toBe('Haniel')
    }
  })
})

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns distinct non-empty ids when crypto.randomUUID is unavailable', () => {
    vi.stubGlobal('crypto', {})
    const ids = Array.from({ length: 50 }, () => newId())
    expect(ids.every(id => id.length > 0)).toBe(true)
    expect(new Set(ids).size).toBe(50)
  })
})

describe('loadState', () => {
  it('returns the sample when nothing is stored', () => {
    const s = loadState(null)
    expect(s.version).toBe(1)
    expect(s.accounts).toHaveLength(3)
  })

  it('does not throw on corrupt JSON and falls back to the sample', () => {
    expect(() => loadState('{bad')).not.toThrow()
    expect(loadState('{bad').version).toBe(1)
  })

  it('falls back to the sample on a wrong version', () => {
    expect(loadState(JSON.stringify({ version: 0 })).accounts).toHaveLength(3)
  })

  it('falls back to the sample on valid JSON with the wrong shape', () => {
    expect(loadState(JSON.stringify({ version: 1, accounts: 'x' })).accounts).toHaveLength(3)
  })

  it('round-trips a saved state', () => {
    const s = sampleState(FIXED)
    expect(loadState(JSON.stringify(s))).toEqual(s)
  })
})

describe('orbyReducer', () => {
  it('records the last account used for a category when an expense is added', () => {
    const s = { ...sampleState(FIXED), lastAccountByCategory: {} }
    const next = orbyReducer(s, {
      type: 'addExpense',
      id: 'tx-new',
      date: '2026-12-13',
      amount: 45050,
      category: 'petrol',
      accountId: 'acc-cash',
      litres: 4.2,
    })
    expect(next.lastAccountByCategory.petrol).toBe('acc-cash')
    expect(next.txns.at(-1)).toMatchObject({ id: 'tx-new', type: 'expense', amount: 45050, litres: 4.2 })
  })

  it('confirmPaid records the period key with the chosen account and adds one expense', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, {
      type: 'confirmPaid',
      id: 'tx-rent',
      today: '2026-12-13',
      commitmentId: 'com-rent',
      accountId: 'acc-icici',
    })
    const rent = next.commitments.find(c => c.id === 'com-rent')!
    expect(rent.paid['2026-12']).toBe('acc-icici')
    expect(next.txns).toHaveLength(s.txns.length + 1)
    expect(next.txns.at(-1)).toMatchObject({
      type: 'expense',
      amount: rent.amount,
      accountId: 'acc-icici',
      category: 'rent',
    })
  })

  it('confirming a commitment already paid this period changes nothing', () => {
    const s = sampleState(FIXED)
    const netflix = s.commitments.find(c => c.id === 'com-netflix')!
    expect(netflix.paid['2026-12']).toBeDefined()
    const next = orbyReducer(s, {
      type: 'confirmPaid',
      id: 'tx-dup',
      today: '2026-12-13',
      commitmentId: 'com-netflix',
      accountId: 'acc-hdfc',
    })
    expect(next).toBe(s)
  })
})

describe('orbyReducer money input and other actions', () => {
  it('ignores an expense whose amount is not a positive whole number of paise', () => {
    const s = sampleState(FIXED)
    const base = { type: 'addExpense' as const, id: 'tx-x', date: '2026-12-13', category: 'food' as const, accountId: 'acc-hdfc' }
    expect(orbyReducer(s, { ...base, amount: 45.5 })).toBe(s)
    expect(orbyReducer(s, { ...base, amount: 0 })).toBe(s)
  })

  it('ignores an income whose amount is not a positive whole number of paise', () => {
    const s = sampleState(FIXED)
    const base = { type: 'addIncome' as const, id: 'tx-y', date: '2026-12-13', category: 'extra-income' as const, accountId: 'acc-hdfc' }
    expect(orbyReducer(s, { ...base, amount: 10.5 })).toBe(s)
    expect(orbyReducer(s, { ...base, amount: 0 })).toBe(s)
  })

  it('adds income to the chosen account', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, {
      type: 'addIncome',
      id: 'tx-bonus',
      date: '2026-12-13',
      amount: 500000,
      category: 'extra-income',
      accountId: 'acc-icici',
    })
    expect(next.txns).toHaveLength(s.txns.length + 1)
    expect(next.txns.at(-1)).toMatchObject({ id: 'tx-bonus', type: 'income', amount: 500000, accountId: 'acc-icici' })
  })

  it('sets one module flag and leaves the other alone', () => {
    const next = orbyReducer(sampleState(FIXED), { type: 'setModule', key: 'debts', on: false })
    expect(next.modules).toEqual({ debts: false, investments: true })
  })
})

describe('addTransfer', () => {
  const base = { type: 'addTransfer' as const, id: 'tx-t', date: '2026-12-13', amount: 200000, fromId: 'acc-hdfc', toId: 'acc-icici' }

  it('moves money between two of the user accounts and records it as a transfer', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, base)
    expect(next.txns.at(-1)).toMatchObject({ type: 'transfer', amount: 200000, accountId: 'acc-hdfc', toAccountId: 'acc-icici' })
    const from = s.accounts[0]
    const to = s.accounts[1]
    expect(accountBalance(from, next.txns)).toBe(accountBalance(from, s.txns) - 200000)
    expect(accountBalance(to, next.txns)).toBe(accountBalance(to, s.txns) + 200000)
  })

  it('leaves income and spending totals unchanged', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, base)
    const sumOf = (txns: typeof s.txns, type: 'income' | 'expense') =>
      txns.filter(t => t.type === type).reduce((n, t) => n + t.amount, 0)
    expect(sumOf(next.txns, 'income')).toBe(sumOf(s.txns, 'income'))
    expect(sumOf(next.txns, 'expense')).toBe(sumOf(s.txns, 'expense'))
  })

  it('refuses a transfer to the same account, a non-positive amount, or an unknown account', () => {
    const s = sampleState(FIXED)
    expect(orbyReducer(s, { ...base, toId: 'acc-hdfc' })).toBe(s)
    expect(orbyReducer(s, { ...base, amount: 0 })).toBe(s)
    expect(orbyReducer(s, { ...base, amount: 10.5 })).toBe(s)
    expect(orbyReducer(s, { ...base, toId: 'acc-nope' })).toBe(s)
  })
})

describe('sampleState', () => {
  it('gives each holding 365 days of history ending at its current value', () => {
    for (const h of sampleState(FIXED).holdings) {
      expect(h.history).toHaveLength(365)
      expect(h.history[364]).toBe(holdingValue(h))
    }
  })

  it('builds identical data for the same date', () => {
    expect(sampleState(FIXED)).toEqual(sampleState(FIXED))
  })

  it('puts salary on the most recent payday and dates period expenses on or before today', () => {
    const s = sampleState(FIXED)
    const salary = s.txns.find(t => t.category === 'salary')!
    expect(salary).toMatchObject({ amount: 8500000, date: '2026-12-01' })
    for (const t of s.txns) {
      expect(t.date >= '2026-12-01' && t.date <= '2026-12-13').toBe(true)
    }
  })

  it('has petrol entries with litres', () => {
    const petrol = sampleState(FIXED).txns.filter(t => t.category === 'petrol')
    expect(petrol.length).toBeGreaterThanOrEqual(2)
    for (const t of petrol) expect(t.litres).toBeGreaterThan(0)
  })

  it('has planner entries for today and within the coming week, dated from today', () => {
    const planner = sampleState(FIXED).planner
    expect(planner.some(e => e.date === '2026-12-13')).toBe(true)
    for (const e of planner) {
      expect(e.date >= '2026-12-13' && e.date <= '2026-12-19').toBe(true)
    }
  })

  it('dates the USD rate with today', () => {
    expect(sampleState(FIXED).usdInr.date).toBe('2026-12-13')
  })
})

describe('orbyStoreReducer', () => {
  it('stays null for non-hydrate actions until the stored state is loaded', () => {
    expect(orbyStoreReducer(null, { type: 'setPhoto' })).toBeNull()
    expect(orbyStoreReducer(null, { type: 'setModule', key: 'debts', on: false })).toBeNull()
  })

  it('takes the loaded state on hydrate and then reduces as normal', () => {
    const loaded = sampleState(FIXED)
    const hydrated = orbyStoreReducer(null, { type: 'hydrate', state: loaded })
    expect(hydrated).toBe(loaded)
    const next = orbyStoreReducer(hydrated, { type: 'setModule', key: 'debts', on: false })
    expect(next?.modules.debts).toBe(false)
  })
})
