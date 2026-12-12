import { describe, it, expect, vi, afterEach } from 'vitest'
import { loadState, newId, orbyReducer, sampleState } from '@/lib/store'
import { holdingValue } from '@/lib/money'

const FIXED = new Date('2026-12-13T10:00:00Z')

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
