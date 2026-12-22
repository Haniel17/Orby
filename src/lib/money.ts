import { saleLeft, type Sale } from './investing'
import type { Account, Debt, FixedCommitment, FixedDeposit, Holding, Savings, Transaction } from './types'

const DAY_MS = 86_400_000

// The user's local calendar date as UTC midnight, so UTC maths matches the local day (IST users after midnight).
export function localToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

// Whole amounts drop the decimals; amounts with paise/cents keep exactly two.
function formatMinor(minor: number, locale: string, currency: string): string {
  const whole = minor % 100 === 0
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(minor / 100)
}

export function formatINR(paise: number): string {
  return formatMinor(paise, 'en-IN', 'INR')
}

export function formatUSD(cents: number): string {
  return formatMinor(cents, 'en-US', 'USD')
}

export function accountBalance(a: Account, txns: Transaction[]): number {
  let balance = a.openingBalance
  for (const t of txns) {
    if (t.past || t.reversed) continue
    if (t.type === 'income' && t.accountId === a.id) balance += t.amount
    else if (t.type === 'expense' && t.accountId === a.id) balance -= t.amount
    else if (t.type === 'transfer') {
      if (t.accountId === a.id) balance -= t.amount
      if (t.toAccountId === a.id) balance += t.amount
    }
  }
  return balance
}

export function wouldOverdraw(a: Account, txns: Transaction[], amount: number): boolean {
  return amount > accountBalance(a, txns)
}

export function holdingValue(h: Holding): number {
  return Math.round(h.quantity * h.price)
}

// Cents x INR per USD = paise. The rate is held as an integer at four decimals (rates with more are rounded to
// four), so the product is an integer until one final divide; a half paise rounds up.
export function usdToPaise(cents: number, usdInr: number): number {
  const rate4 = Math.round(usdInr * 10000)
  return Math.round((cents * rate4) / 10000)
}

// Quarterly compounding over the exact span in 365-day years, so a part-year term is compounded for its fraction.
export function maturityValue(fd: FixedDeposit): number {
  const years = (Date.parse(fd.maturityDate) - Date.parse(fd.startDate)) / DAY_MS / 365
  return Math.round(fd.principal * (1 + fd.ratePct / 100 / 4) ** (4 * years))
}

export interface NetWorth {
  total: number
  parts: {
    accounts: number
    fds: number
    inStocks: number
    usStocks: number
    usStocksUsd: number
    mutualFunds: number
    debts: number
  }
}

// Module gates for net worth: a turned-off module keeps its data but its numbers are not counted.
export function netWorthInputs(s: {
  modules: { debts: boolean; investments: boolean }
  holdings: Holding[]
  fds: FixedDeposit[]
  debts: Debt[]
  sales?: Sale[]
}) {
  return {
    holdings: s.modules.investments ? s.holdings : [],
    fds: s.modules.investments ? s.fds : [],
    debts: s.modules.debts ? s.debts : [],
    sales: s.modules.investments ? (s.sales ?? []) : [],
  }
}

// Fixed deposits count at principal; accrued interest is not added here.
export function netWorth(i: {
  accounts: Account[]
  txns: Transaction[]
  holdings: Holding[]
  fds: FixedDeposit[]
  debts: Debt[]
  usdInr: number
  sales?: Sale[]
}): NetWorth {
  // Each kind's sale money not yet put back in counts with it, as the portfolio counts it.
  const sales = i.sales ?? []
  const values = (kind: Holding['kind']) => [
    ...i.holdings.filter(h => h.kind === kind).map(holdingValue),
    ...sales.filter(s => s.kind === kind).map(saleLeft),
  ]
  const ofKind = (kind: Holding['kind']) => sum(values(kind))
  const usStocksUsd = ofKind('us-stock')
  const parts = {
    accounts: sum(i.accounts.map(a => accountBalance(a, i.txns))),
    fds: sum(i.fds.map(f => f.principal)),
    inStocks: ofKind('in-stock'),
    usStocksUsd,
    // Converted one by one, as the portfolio does, so the two totals agree to the paisa.
    usStocks: sum(values('us-stock').map(v => usdToPaise(v, i.usdInr))),
    mutualFunds: ofKind('mutual-fund'),
    debts: sum(i.debts.map(d => d.owed)),
  }
  const total = parts.accounts + parts.fds + parts.inStocks + parts.usStocks + parts.mutualFunds - parts.debts
  return { total, parts }
}

// Day `day` of a UTC month, clamped to that month's last day. `month` may overflow (12 = next January).
export function dayOf(year: number, month: number, day: number): number {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return Date.UTC(year, month, Math.min(day, last))
}

function utcParts(d: Date) {
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth()
  return { y, m, t: Date.UTC(y, m, d.getUTCDate()) }
}

// Most recent payday on or before today, as UTC midnight ms.
export function periodStart(today: Date, payday: number): number {
  const { y, m, t } = utcParts(today)
  const p = dayOf(y, m, payday)
  return p > t ? dayOf(y, m - 1, payday) : p
}

// The first payday strictly after today, as UTC midnight.
export function nextPayday(today: Date, payday: number): Date {
  const { y, m, t } = utcParts(today)
  const p = dayOf(y, m, payday)
  return new Date(p > t ? p : dayOf(y, m + 1, payday))
}

// One occurrence of a monthly due. `month` (YYYY-MM of its date) is the key its paid record is stored under.
export interface Occurrence {
  month: string
  date: number // UTC midnight ms
}

// The occurrences of a due day (clamped to each month's length) that fall in [from, until). Windows are under a
// month, so this month and the next cover every one.
export function occurrencesBetween(dueDay: number, from: number, until: number): Occurrence[] {
  const f = new Date(from)
  const out: Occurrence[] = []
  for (const offset of [0, 1]) {
    const date = dayOf(f.getUTCFullYear(), f.getUTCMonth() + offset, dueDay)
    if (date >= from && date < until) out.push({ month: new Date(date).toISOString().slice(0, 7), date })
  }
  return out
}

// Commitments and debts: every occurrence inside the pay period holding today, [periodStart, nextPayday). Zero, one or two.
export function periodOccurrences(dueDay: number, today: Date, payday: number): Occurrence[] {
  return occurrencesBetween(dueDay, periodStart(today, payday), nextPayday(today, payday).getTime())
}

// The unpaid occurrences of a debt in the period holding today, in date order, each with what it asks for. Each takes
// the monthly due, or what is still owed after the earlier unpaid ones; an occurrence that gets 0 is left out.
export function debtDues(d: Debt, today: Date, payday: number): { occurrence: Occurrence; amount: number }[] {
  let left = d.owed
  const out: { occurrence: Occurrence; amount: number }[] = []
  for (const occurrence of periodOccurrences(d.dueDay, today, payday)) {
    if (d.paid?.[occurrence.month] !== undefined) continue
    const amount = Math.min(d.monthlyDue, left)
    left -= amount
    if (amount > 0) out.push({ occurrence, amount })
  }
  return out
}

// The first occurrence on or after `from`, shown for a period that has none.
export function nextOccurrence(dueDay: number, from: number): number {
  const f = new Date(from)
  const d = dayOf(f.getUTCFullYear(), f.getUTCMonth(), dueDay)
  return d >= from ? d : dayOf(f.getUTCFullYear(), f.getUTCMonth() + 1, dueDay)
}

export function safeToSpend(i: {
  accounts: Account[]
  txns: Transaction[]
  commitments: FixedCommitment[]
  debts: Debt[]
  savings: Savings
  salary: number
  today: Date
  payday: number
}): number {
  // A card below its minimum lowers the total by the shortfall, since that has to be topped up.
  const balance = sum(i.accounts.map(a => accountBalance(a, i.txns) - (a.minBalance ?? 0)))
  // Each unpaid occurrence in this period is reserved once; a paid one has already left an account.
  const unpaid = sum(
    i.commitments.map(c => c.amount * periodOccurrences(c.dueDay, i.today, i.payday).filter(o => c.paid[o.month] === undefined).length),
  )
  const debtReserve = sum(i.debts.map(d => sum(debtDues(d, i.today, i.payday).map(x => x.amount))))
  const setAside = i.savings.mode === 'amount' ? i.savings.value : Math.round((i.salary * i.savings.value) / 100)

  return balance - unpaid - debtReserve - setAside
}

// Whole percentages that sum to exactly 100 (largest remainder). All zero when there is nothing to share.
export function percentShares(values: number[]): number[] {
  const total = sum(values)
  if (total <= 0) return values.map(() => 0)
  const raw = values.map(v => (v * 100) / total)
  const shares = raw.map(Math.floor)
  let left = 100 - sum(shares)
  const byRemainder = raw.map((r, i) => i).sort((a, b) => raw[b] - Math.floor(raw[b]) - (raw[a] - Math.floor(raw[a])) || a - b)
  for (const i of byRemainder) {
    if (left === 0) break
    shares[i] += 1
    left -= 1
  }
  return shares
}

export type ParsedRupees = { ok: true; paise: number } | { ok: false; error: string }

// Typed rupee text to whole paise by string maths, so 45.50 never goes through a float. Zero is refused unless
// allowZero (an account may start empty; an expense of nothing is a mistake).
export function parseRupees(input: string, allowZero = false): ParsedRupees {
  const fail = (error: string): ParsedRupees => ({ ok: false, error })
  const text = input.trim().replace(/^₹\s*/, '')
  if (text === '') return fail('Enter an amount.')
  if (text.startsWith('-')) return fail('Enter a positive amount.')
  // Indian (1,23,456) or Western (123,456) grouping only, with optional decimals.
  if (text.includes(',') && !/^(\d{1,2}(,\d{2})*,\d{3}|\d{1,3}(,\d{3})+)(\.\d*)?$/.test(text))
    return fail('Check the commas in the amount, like 1,23,456 or 123,456.')

  const digits = text.replace(/,/g, '')
  const m = /^(\d*)(?:\.(\d*))?$/.exec(digits)
  if (!m || (m[1] === '' && (m[2] ?? '') === '')) return fail('Enter the amount as a number, like 450 or 45.50.')
  const frac = m[2] ?? ''
  if (frac.length > 2) return fail('Use at most two decimal places, like 45.50.')

  const paise = Number(m[1] || '0') * 100 + Number(frac.padEnd(2, '0'))
  if (!Number.isSafeInteger(paise)) return fail('That amount is too large.')
  if (paise === 0 && !allowZero) return fail('Enter an amount above zero.')
  return { ok: true, paise }
}
