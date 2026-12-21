import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  keepUnreadableBackup,
  loadState,
  newId,
  orbyReducer,
  orbyStoreReducer,
  readState,
  recoverSavedData,
  sampleState,
} from '@/lib/store'
import { accountBalance, holdingValue, localToday, netWorth, netWorthInputs } from '@/lib/money'
import type { OrbyState } from '@/lib/sample-data'

const FIXED = new Date('2026-12-13T10:00:00Z')

describe('localToday', () => {
  it('returns the local calendar date as UTC midnight', () => {
    // Built from local components, so the test passes in any machine zone.
    expect(localToday(new Date(2027, 0, 1, 1, 30)).toISOString()).toBe('2027-01-01T00:00:00.000Z')
  })
})

describe('loadState shape checks', () => {
  it('falls back to an empty account when a transaction has a non-numeric amount', () => {
    const s = sampleState(FIXED)
    const bad = { ...s, profile: { name: 'Other' }, txns: [{ ...s.txns[0], amount: 'lots' }] }
    const loaded = loadState(JSON.stringify(bad))
    expect(loaded.profile.name).toBe('')
    expect(loaded.txns.some(t => t.amount === ('lots' as unknown))).toBe(false)
  })

  it('falls back to an empty account on a holding without history, a bad date, or a bad schedule', () => {
    const s = sampleState(FIXED)
    const noHistory = { ...s.holdings[0], history: undefined }
    const cases = [
      { ...s, profile: { name: 'Other' }, holdings: [noHistory] },
      { ...s, profile: { name: 'Other' }, txns: [{ ...s.txns[0], date: '2026/12/01' }] },
      { ...s, profile: { name: 'Other' }, schedule: { kind: 'monthly' } },
    ]
    for (const bad of cases) {
      expect(loadState(JSON.stringify(bad)).profile.name).toBe('')
    }
  })
  it('loads saves without the newer module switches, and rejects a switch that is not true or false', () => {
    const s = sampleState(FIXED)
    expect(loadState(JSON.stringify({ ...s, profile: { name: 'Other' }, modules: { debts: true, investments: true } })).profile.name).toBe(
      'Other',
    )
    expect(loadState(JSON.stringify({ ...s, profile: { name: 'Other' }, modules: { ...s.modules, work: false } })).modules.work).toBe(false)
    expect(loadState(JSON.stringify({ ...s, profile: { name: 'Other' }, modules: { ...s.modules, work: 'no' } })).profile.name).toBe('')
  })
})

// A valid base with name 'Other', so a fallback to sample shows 'Haniel' and an accepted edit shows its own value.
// The patches write shapes the type forbids on purpose, so this one place opts out of the type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const edited = (patch: (x: any) => void) => {
  const x = structuredClone(sampleState(FIXED))
  x.profile.name = 'Other'
  patch(x)
  return loadState(JSON.stringify(x))
}

describe('loadState checks added in the final review', () => {
  it('rejects a profile name that is not text', () => {
    expect(edited(x => (x.profile.name = 42)).profile.name).toBe('')
    expect(edited(() => {}).profile.name).toBe('Other')
  })

  it('rejects a photo that is not an image data URL, and keeps a valid one', () => {
    expect(edited(x => (x.profile.photo = 'https://example.com/a.png')).profile.name).toBe('')
    expect(edited(x => (x.profile.photo = 'data:image/png;base64,AAAA')).profile.photo).toBe('data:image/png;base64,AAAA')
  })

  it('rejects a savings mode that is not amount or percent', () => {
    expect(edited(x => (x.savings.mode = 'fortnight')).profile.name).toBe('')
  })

  it('rejects a savings value that is negative or not a whole number', () => {
    expect(edited(x => (x.savings.value = -5)).profile.name).toBe('')
    expect(edited(x => (x.savings.value = 1.5)).profile.name).toBe('')
  })

  it('rejects a holding kind outside its enum', () => {
    expect(edited(x => (x.holdings[0].kind = 'crypto')).profile.name).toBe('')
  })

  it('rejects a debt kind outside its enum', () => {
    expect(edited(x => (x.debts[0].kind = 'mortgage')).profile.name).toBe('')
  })

  it('rejects a transaction category outside its enum', () => {
    expect(edited(x => (x.txns[0].category = 'drinks')).profile.name).toBe('')
  })

  it('rejects a module flag that is not a boolean', () => {
    expect(edited(x => (x.modules.debts = 'yes')).profile.name).toBe('')
  })

  it('rejects a payday outside 1 to 31', () => {
    expect(edited(x => (x.payday = 0)).profile.name).toBe('')
    expect(edited(x => (x.payday = 32)).profile.name).toBe('')
    expect(edited(x => (x.payday = 1.5)).profile.name).toBe('')
  })

  it('rejects a commitment due day outside 1 to 31', () => {
    expect(edited(x => (x.commitments[0].dueDay = 0)).profile.name).toBe('')
  })

  it('rejects a debt with a negative amount owed or monthly due', () => {
    expect(edited(x => (x.debts[0].owed = -1)).profile.name).toBe('')
    expect(edited(x => (x.debts[0].monthlyDue = -1)).profile.name).toBe('')
    expect(edited(x => (x.debts[0].owed = 0)).debts[0].owed).toBe(0)
  })

  it('rejects a debt due day outside 1 to 31, like a commitment', () => {
    expect(edited(x => (x.debts[0].dueDay = 0)).profile.name).toBe('')
    expect(edited(x => (x.debts[0].dueDay = 32)).profile.name).toBe('')
    expect(edited(x => (x.debts[0].dueDay = 15)).debts[0].dueDay).toBe(15)
  })

  it('rejects a date that is not a real calendar day, and keeps a real one', () => {
    expect(edited(x => (x.txns[0].date = '2026-02-31')).profile.name).toBe('')
    expect(edited(x => (x.txns[0].date = '2026-13-01')).profile.name).toBe('')
    expect(edited(x => (x.txns[0].date = '2028-02-29')).txns[0].date).toBe('2028-02-29')
  })

  it('rejects a debt paid map with non-text values, and accepts one keyed by period', () => {
    expect(edited(x => (x.debts[0].paid = { '2026-12': 7 })).profile.name).toBe('')
    expect(edited(x => (x.debts[0].paid = { '2026-12': 'acc-hdfc' })).debts[0].paid).toEqual({ '2026-12': 'acc-hdfc' })
  })

  it('defaults a debt without a paid map to an empty one', () => {
    expect(edited(x => delete x.debts[0].paid).debts[0].paid).toEqual({})
  })
})

describe('recoverSavedData', () => {
  it('starts empty with nothing held back when nothing is stored', () => {
    const r = recoverSavedData(null, () => false)
    expect(r).toMatchObject({ recovered: false, copyKept: false, holdFirstSave: false })
  })

  it('holds the first save when unreadable data could not be kept, so the old data is not replaced yet', () => {
    const r = recoverSavedData('{bad', () => false)
    expect(r).toMatchObject({ recovered: true, copyKept: false, holdFirstSave: true })
    expect(r.state.profile.name).toBe('')
  })

  it('does not hold the first save when the unreadable copy was kept', () => {
    expect(recoverSavedData('{bad', () => true)).toMatchObject({ recovered: true, copyKept: true, holdFirstSave: false })
  })
})

describe('readState and the unreadable-data backup', () => {
  it('reports recovered only when saved data is unreadable or invalid', () => {
    expect(readState(null).recovered).toBe(false)
    expect(readState('{bad').recovered).toBe(true)
    expect(readState(JSON.stringify({ version: 1, accounts: 'x' })).recovered).toBe(true)
    expect(readState(JSON.stringify(sampleState(FIXED))).recovered).toBe(false)
  })

  const storeWith = (initial: Record<string, string> = {}) => {
    const store = new Map<string, string>(Object.entries(initial))
    const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    return { store, fake }
  }

  it('keeps the raw text under the backup key and reports it kept', () => {
    const { store, fake } = storeWith()
    expect(keepUnreadableBackup(fake, '{bad')).toBe(true)
    expect(store.get('orby:v1.backup')).toBe('{bad')
  })

  it('keeps a second, different unreadable copy under the next free key and leaves the first alone', () => {
    const { store, fake } = storeWith()
    keepUnreadableBackup(fake, '{bad')
    expect(keepUnreadableBackup(fake, '{worse')).toBe(true)
    expect(store.get('orby:v1.backup')).toBe('{bad')
    expect(store.get('orby:v1.backup.2')).toBe('{worse')
  })

  it('reports the same text already held as kept, without writing again', () => {
    const { store, fake } = storeWith({ 'orby:v1.backup': '{bad' })
    const setItem = vi.spyOn(fake, 'setItem')
    expect(keepUnreadableBackup(fake, '{bad')).toBe(true)
    expect(setItem).not.toHaveBeenCalled()
    expect(store.size).toBe(1)
  })

  it('reports not kept when the write fails, and never throws', () => {
    const fake = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(keepUnreadableBackup(fake, '{bad')).toBe(false)
  })

  it('reports not kept, and overwrites nothing, once ten copies are held', () => {
    const initial = Object.fromEntries(
      ['orby:v1.backup', ...Array.from({ length: 9 }, (_, i) => `orby:v1.backup.${i + 2}`)].map(k => [k, `old ${k}`]),
    )
    const { store, fake } = storeWith(initial)
    expect(keepUnreadableBackup(fake, '{new')).toBe(false)
    expect([...store.values()].includes('{new')).toBe(false)
    expect(store.size).toBe(10)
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
  it('starts empty when nothing is stored', () => {
    const s = loadState(null)
    expect(s.version).toBe(1)
    expect(s.accounts).toHaveLength(0)
  })

  it('does not throw on corrupt JSON and falls back to the sample', () => {
    expect(() => loadState('{bad')).not.toThrow()
    expect(loadState('{bad').version).toBe(1)
  })

  it('starts empty on a wrong version', () => {
    expect(loadState(JSON.stringify({ version: 0 })).accounts).toHaveLength(0)
  })

  it('starts empty on valid JSON with the wrong shape', () => {
    expect(loadState(JSON.stringify({ version: 1, accounts: 'x' })).accounts).toHaveLength(0)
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
      today: '2026-12-13',
      amount: 45050,
      category: 'petrol',
      accountId: 'acc-cash',
      litres: 4.2,
    })
    expect(next.lastAccountByCategory.petrol).toBe('acc-cash')
    expect(next.txns.at(-1)).toMatchObject({ id: 'tx-new', type: 'expense', amount: 45050, litres: 4.2 })
  })

  it('confirmPaid records the occurrence month with the chosen account and adds one expense', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, {
      type: 'confirmPaid',
      id: 'tx-rent',
      today: '2026-12-13',
      commitmentId: 'com-rent',
      accountId: 'acc-icici',
      month: '2026-12',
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
      month: '2026-12',
    })
    expect(next).toBe(s)
  })

  it('confirmPaid ignores a month that is not an occurrence in the current period', () => {
    const s = sampleState(FIXED)
    expect(
      orbyReducer(s, {
        type: 'confirmPaid',
        id: 'tx-x',
        today: '2026-12-13',
        commitmentId: 'com-rent',
        accountId: 'acc-icici',
        month: '2026-11',
      }),
    ).toBe(s)
  })
})

describe('orbyReducer money input and other actions', () => {
  it('ignores an expense whose amount is not a positive whole number of paise', () => {
    const s = sampleState(FIXED)
    const base = {
      type: 'addExpense' as const,
      id: 'tx-x',
      date: '2026-12-13',
      today: '2026-12-13',
      category: 'food' as const,
      accountId: 'acc-hdfc',
    }
    expect(orbyReducer(s, { ...base, amount: 45.5 })).toBe(s)
    expect(orbyReducer(s, { ...base, amount: 0 })).toBe(s)
  })

  it('ignores an income whose amount is not a positive whole number of paise', () => {
    const s = sampleState(FIXED)
    const base = {
      type: 'addIncome' as const,
      id: 'tx-y',
      date: '2026-12-13',
      today: '2026-12-13',
      category: 'extra-income' as const,
      accountId: 'acc-hdfc',
    }
    expect(orbyReducer(s, { ...base, amount: 10.5 })).toBe(s)
    expect(orbyReducer(s, { ...base, amount: 0 })).toBe(s)
  })

  it('adds income to the chosen account', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, {
      type: 'addIncome',
      id: 'tx-bonus',
      date: '2026-12-13',
      today: '2026-12-13',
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

describe('money dates are real and not in the future', () => {
  const s = sampleState(FIXED)
  const today = '2026-12-13'

  it('refuses a malformed or future date on expenses, income and transfers, and accepts today', () => {
    const exp = { type: 'addExpense' as const, id: 'x', amount: 1000, category: 'food' as const, accountId: 'acc-hdfc', today }
    const inc = { type: 'addIncome' as const, id: 'x', amount: 1000, category: 'extra-income' as const, accountId: 'acc-hdfc', today }
    const tr = { type: 'addTransfer' as const, id: 'x', amount: 1000, fromId: 'acc-hdfc', toId: 'acc-icici', today }
    for (const date of ['2026/12/13', '13-12-2026', '', '2026-12-14', '2027-01-01']) {
      expect(orbyReducer(s, { ...exp, date })).toBe(s)
      expect(orbyReducer(s, { ...inc, date })).toBe(s)
      expect(orbyReducer(s, { ...tr, date })).toBe(s)
    }
    expect(orbyReducer(s, { ...exp, date: today }).txns).toHaveLength(s.txns.length + 1)
  })
})

describe('payDebt', () => {
  const s = sampleState(FIXED)
  const pay = { type: 'payDebt' as const, id: 'tx-cc', today: '2026-12-13', debtId: 'debt-cc', month: '2026-12' }
  const netWorthOf = (st: OrbyState) =>
    netWorth({ accounts: st.accounts, txns: st.txns, usdInr: st.usdInr.rate, ...netWorthInputs(st) }).total

  it('records the monthly due as an expense from the chosen account and marks it paid for the occurrence', () => {
    const next = orbyReducer(s, { ...pay, accountId: 'acc-icici' })
    expect(next.debts.find(d => d.id === 'debt-cc')?.paid).toEqual({ '2026-12': 'acc-icici' })
    expect(next.txns.at(-1)).toMatchObject({
      id: 'tx-cc',
      type: 'expense',
      amount: 185000,
      accountId: 'acc-icici',
      category: 'other',
      note: 'Credit card',
    })
  })

  it('lowers the debt owed by the amount paid, so paying a debt keeps net worth the same', () => {
    const next = orbyReducer(s, { ...pay, accountId: 'acc-icici' })
    expect(next.debts.find(d => d.id === 'debt-cc')?.owed).toBe(1845000 - 185000)
    expect(accountBalance(s.accounts[1], next.txns)).toBe(accountBalance(s.accounts[1], s.txns) - 185000)
    expect(netWorthOf(next)).toBe(netWorthOf(s))
  })

  it('pays only what is owed when that is less than a monthly due, so net worth still does not change', () => {
    const small = { ...s, debts: s.debts.map(d => (d.id === 'debt-cc' ? { ...d, owed: 100000 } : d)) }
    const next = orbyReducer(small, { ...pay, accountId: 'acc-icici' })
    expect(next.txns.at(-1)).toMatchObject({ amount: 100000, type: 'expense', accountId: 'acc-icici' })
    expect(next.debts.find(d => d.id === 'debt-cc')?.owed).toBe(0)
    expect(netWorthOf(next)).toBe(netWorthOf(small))
  })

  it('pays each occurrence its own amount: the first takes the monthly due, the second what is left', () => {
    const two = {
      ...s,
      payday: 30,
      debts: [{ id: 'd', kind: 'loan' as const, name: 'Loan', owed: 50000, monthlyDue: 34000, dueDay: 29, paid: {} }],
    }
    const first = orbyReducer(two, {
      type: 'payDebt',
      id: 't1',
      today: '2026-03-01',
      debtId: 'd',
      accountId: 'acc-icici',
      month: '2026-02',
    })
    expect(first.txns.at(-1)).toMatchObject({ amount: 34000 })
    expect(first.debts[0]).toMatchObject({ owed: 16000, paid: { '2026-02': 'acc-icici' } })
    const second = orbyReducer(first, {
      type: 'payDebt',
      id: 't2',
      today: '2026-03-01',
      debtId: 'd',
      accountId: 'acc-icici',
      month: '2026-03',
    })
    expect(second.txns.at(-1)).toMatchObject({ amount: 16000 })
    expect(second.debts[0].owed).toBe(0)
  })

  it('ignores a payment when nothing is owed', () => {
    const cleared = { ...s, debts: s.debts.map(d => (d.id === 'debt-cc' ? { ...d, owed: 0 } : d)) }
    expect(orbyReducer(cleared, { ...pay, accountId: 'acc-icici' })).toBe(cleared)
  })

  it('does nothing when the debt is already paid for that occurrence, or the account, debt or occurrence is unknown', () => {
    const once = orbyReducer(s, { ...pay, accountId: 'acc-icici' })
    expect(orbyReducer(once, { ...pay, id: 'tx-dup', accountId: 'acc-hdfc' })).toBe(once)
    expect(orbyReducer(s, { ...pay, accountId: 'acc-nope' })).toBe(s)
    expect(orbyReducer(s, { ...pay, debtId: 'debt-nope', accountId: 'acc-icici' })).toBe(s)
    expect(orbyReducer(s, { ...pay, month: '2026-11', accountId: 'acc-icici' })).toBe(s)
  })
})

describe('addTransfer', () => {
  const base = {
    type: 'addTransfer' as const,
    id: 'tx-t',
    date: '2026-12-13',
    today: '2026-12-13',
    amount: 200000,
    fromId: 'acc-hdfc',
    toId: 'acc-icici',
  }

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
    const sumOf = (txns: typeof s.txns, type: 'income' | 'expense') => txns.filter(t => t.type === type).reduce((n, t) => n + t.amount, 0)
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

describe('planner entries', () => {
  const s = sampleState(FIXED)
  const entry = { date: '2026-12-20', title: '  Dentist  ', kind: 'event' as const, start: '13:00', end: '14:00' }

  it('adds an entry with a trimmed title and keeps its times', () => {
    const next = orbyReducer(s, { type: 'addPlannerEntry', id: 'pl-new', entry })
    expect(next.planner.at(-1)).toMatchObject({ id: 'pl-new', date: '2026-12-20', title: 'Dentist', start: '13:00', end: '14:00' })
    expect(next.planner).toHaveLength(s.planner.length + 1)
  })

  it('refuses an entry with no title, a bad date, or an end before the start', () => {
    expect(orbyReducer(s, { type: 'addPlannerEntry', id: 'x', entry: { ...entry, title: ' ' } })).toBe(s)
    expect(orbyReducer(s, { type: 'addPlannerEntry', id: 'x', entry: { ...entry, date: '2026-02-30' } })).toBe(s)
    expect(orbyReducer(s, { type: 'addPlannerEntry', id: 'x', entry: { ...entry, end: '12:00' } })).toBe(s)
  })

  it('updates an entry in place and can drop its times', () => {
    const next = orbyReducer(s, {
      type: 'updatePlannerEntry',
      id: 'pl-dentist',
      entry: { date: '2026-12-21', title: 'Dentist', kind: 'event' },
    })
    const changed = next.planner.find(e => e.id === 'pl-dentist')
    expect(changed).toMatchObject({ date: '2026-12-21', title: 'Dentist' })
    expect(changed?.start).toBeUndefined()
    expect(next.planner.filter(e => e.id !== 'pl-dentist')).toEqual(s.planner.filter(e => e.id !== 'pl-dentist'))
  })

  it('leaves state alone when updating an unknown entry or with invalid input', () => {
    expect(orbyReducer(s, { type: 'updatePlannerEntry', id: 'nope', entry })).toBe(s)
    expect(orbyReducer(s, { type: 'updatePlannerEntry', id: 'pl-dentist', entry: { ...entry, title: '' } })).toBe(s)
  })

  it('removes an entry by id and ignores unknown ids', () => {
    const next = orbyReducer(s, { type: 'removePlannerEntry', id: 'pl-gym' })
    expect(next.planner.some(e => e.id === 'pl-gym')).toBe(false)
    expect(orbyReducer(s, { type: 'removePlannerEntry', id: 'nope' })).toBe(s)
  })
})

describe('setSchedule and setName', () => {
  const s = sampleState(FIXED)

  it('saves a valid rotation and refuses an invalid schedule', () => {
    const rot = { kind: 'rotation' as const, on: 4, off: 2, anchor: '2026-12-01', start: '07:00', end: '15:00' }
    expect(orbyReducer(s, { type: 'setSchedule', schedule: rot }).schedule).toEqual(rot)
    expect(orbyReducer(s, { type: 'setSchedule', schedule: { ...rot, on: 0 } })).toBe(s)
  })

  it('trims the name and refuses an empty or over-long one', () => {
    expect(orbyReducer(s, { type: 'setName', name: '  Asha  ' }).profile.name).toBe('Asha')
    expect(orbyReducer(s, { type: 'setName', name: '   ' })).toBe(s)
    expect(orbyReducer(s, { type: 'setName', name: 'x'.repeat(61) })).toBe(s)
  })
})

describe('setPhoto validation', () => {
  it('accepts a JPEG, PNG or WebP data URL and removal, and refuses anything else', () => {
    const s = sampleState(FIXED)
    expect(orbyReducer(s, { type: 'setPhoto', dataUrl: 'data:image/webp;base64,AAAA' }).profile.photo).toBe('data:image/webp;base64,AAAA')
    expect(orbyReducer(s, { type: 'setPhoto', dataUrl: undefined }).profile.photo).toBeUndefined()
    expect(orbyReducer(s, { type: 'setPhoto', dataUrl: 'https://example.com/a.png' })).toBe(s)
    expect(orbyReducer(s, { type: 'setPhoto', dataUrl: 'data:text/html;base64,AAAA' })).toBe(s)
  })
})

describe('loadState validates the planner and schedule it will read', () => {
  it('falls back to an empty account when a weekly schedule has no day list or a planner time is not text', () => {
    const s = sampleState(FIXED)
    const badDays = { ...s, profile: { name: 'Other' }, schedule: { kind: 'weekly', days: 'mon', start: '09:00', end: '18:00' } }
    const badTime = { ...s, profile: { name: 'Other' }, planner: [{ ...s.planner[0], start: 9 }] }
    const badRotation = {
      ...s,
      profile: { name: 'Other' },
      schedule: { kind: 'rotation', on: 4, off: 2, anchor: 'soon', start: '07:00', end: '15:00' },
    }
    for (const bad of [badDays, badTime, badRotation]) expect(loadState(JSON.stringify(bad)).profile.name).toBe('')
  })
})

describe('adding investments', () => {
  it('addPurchase adds to a held stock and survives a save and reload', () => {
    const s = sampleState(FIXED)
    const infy = s.holdings.find(h => h.symbol === 'INFY')!
    const next = orbyReducer(s, {
      type: 'addPurchase',
      id: 'h-new',
      today: '2026-12-13',
      entry: { kind: 'in-stock', symbol: 'infy', name: '', quantity: 5, price: 170000, date: '2026-12-13' },
    })
    const after = next.holdings.find(h => h.id === infy.id)!
    expect(next.holdings).toHaveLength(s.holdings.length)
    expect(after.quantity).toBe(infy.quantity + 5)
    expect(after.history.at(-1)).toBe(holdingValue(after))
    expect(loadState(JSON.stringify(next)).holdings).toEqual(next.holdings)
  })

  it('addPurchase and addFd ignore input that fails the checks', () => {
    const s = sampleState(FIXED)
    const future = orbyReducer(s, {
      type: 'addPurchase',
      id: 'x',
      today: '2026-12-13',
      entry: { kind: 'us-stock', symbol: 'NVDA', name: 'Nvidia', quantity: 2, price: 14000, date: '2026-12-14' },
    })
    expect(future).toBe(s)
    const noBank = orbyReducer(s, {
      type: 'addFd',
      id: 'f',
      today: '2026-12-13',
      entry: { bank: '', principal: 100, ratePct: 7, startDate: '2026-01-01', maturityDate: '2027-01-01' },
    })
    expect(noBank).toBe(s)
  })

  it('addFd adds a deposit that counts in net worth at principal', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, {
      type: 'addFd',
      id: 'fd-new',
      today: '2026-12-13',
      entry: { bank: 'Axis', principal: 5_000_000, ratePct: 7.1, startDate: '2026-12-01', maturityDate: '2027-12-01' },
    })
    expect(next.fds.at(-1)).toMatchObject({ id: 'fd-new', bank: 'Axis', principal: 5_000_000 })
    const nw = (x: OrbyState) => netWorth({ accounts: x.accounts, txns: x.txns, ...netWorthInputs(x), usdInr: x.usdInr.rate }).total
    expect(nw(next) - nw(s)).toBe(5_000_000)
  })
})

describe('empty account', () => {
  it('is what a new account loads, and passes the saved-data checks', () => {
    const fresh = readState(null)
    expect(fresh.recovered).toBe(false)
    expect(fresh.state.txns).toEqual([])
    expect(fresh.state.salary).toBe(0)
    expect(readState(JSON.stringify(fresh.state))).toEqual({ state: fresh.state, recovered: false })
  })

  it('start fresh clears every entry and keeps the name and photo', () => {
    const s = { ...sampleState(FIXED), profile: { name: 'Haniel', photo: 'data:image/png;base64,AAAA' } }
    const next = orbyReducer(s, { type: 'reset', today: FIXED })
    expect(next.profile).toEqual(s.profile)
    for (const k of ['accounts', 'txns', 'commitments', 'debts', 'holdings', 'fds', 'planner', 'tasks', 'goals'] as const)
      expect(next[k]).toEqual([])
    expect(next.budgets).toEqual({})
    expect(next.salary).toBe(0)
  })
})

describe('past and reversed transactions', () => {
  const today = '2026-12-13'
  const exp = { type: 'addExpense' as const, id: 'old', amount: 5000, category: 'food' as const, accountId: 'acc-hdfc', today }
  const balance = (s: OrbyState) =>
    accountBalance(
      s.accounts.find(a => a.id === 'acc-hdfc')!,
      s.txns,
    )

  it('keeps a past entry in history without moving the balance', () => {
    const s = sampleState(FIXED)
    const next = orbyReducer(s, { ...exp, date: '2026-11-02', past: true })!
    expect(next.txns.at(-1)).toMatchObject({ id: 'old', past: true })
    expect(balance(next)).toBe(balance(s))
  })

  it('never marks an entry dated today as past', () => {
    const next = orbyReducer(sampleState(FIXED), { ...exp, date: today, past: true })!
    expect(next.txns.at(-1)?.past).toBeUndefined()
  })

  it('reverses an entry so it stops counting, and undoes the reversal', () => {
    const s = orbyReducer(sampleState(FIXED), { ...exp, date: today })!
    const reversed = orbyReducer(s, { type: 'setReversed', id: 'old', reversed: true })!
    expect(reversed.txns.find(t => t.id === 'old')?.reversed).toBe(true)
    expect(balance(reversed)).toBe(balance(s) + 5000)
    const undone = orbyReducer(reversed, { type: 'setReversed', id: 'old', reversed: false })!
    expect(undone.txns.find(t => t.id === 'old')).not.toHaveProperty('reversed')
    expect(balance(undone)).toBe(balance(s))
  })

  it('deletes an entry made by mistake, giving its money back to the balance', () => {
    const s = orbyReducer(sampleState(FIXED), { ...exp, date: today })!
    const gone = orbyReducer(s, { type: 'removeTxn', id: 'old' })!
    expect(gone.txns.some(t => t.id === 'old')).toBe(false)
    expect(gone.txns).toHaveLength(s.txns.length - 1)
    expect(balance(gone)).toBe(balance(s) + 5000)
  })
})

describe('importTxns', () => {
  const row = { date: '2026-12-01', amount: 45050, type: 'expense' as const, category: 'food' as const, note: ' Swiggy ' }
  it('adds checked rows to the account, kept as history when the balance already has them', () => {
    const s = sampleState(FIXED)
    const acc = s.accounts[0]
    const before = accountBalance(acc, s.txns)
    const kept = orbyReducer(s, { type: 'importTxns', ids: ['i1'], today: '2026-12-13', accountId: acc.id, rows: [row], past: true })
    expect(kept.txns.at(-1)).toEqual({
      id: 'i1',
      date: '2026-12-01',
      amount: 45050,
      type: 'expense',
      accountId: acc.id,
      category: 'food',
      note: 'Swiggy',
      past: true,
    })
    expect(accountBalance(acc, kept.txns)).toBe(before)
    const live = orbyReducer(s, { type: 'importTxns', ids: ['i1'], today: '2026-12-13', accountId: acc.id, rows: [row], past: false })
    expect(accountBalance(acc, live.txns)).toBe(before - 45050)
  })
  it('leaves out bad rows and refuses an unknown account', () => {
    const s = sampleState(FIXED)
    const bad = [
      { ...row, amount: 0 },
      { ...row, date: '2027-01-01' },
      { ...row, category: 'salary' as const },
      { ...row, type: 'income' as const, category: 'extra-income' as const },
    ]
    const next = orbyReducer(s, {
      type: 'importTxns',
      ids: ['a', 'b', 'c', 'd'],
      today: '2026-12-13',
      accountId: s.accounts[0].id,
      rows: bad,
      past: false,
    })
    expect(next.txns.length).toBe(s.txns.length + 1)
    expect(orbyReducer(s, { type: 'importTxns', ids: ['a'], today: '2026-12-13', accountId: 'nope', rows: [row], past: false })).toBe(s)
  })
})
