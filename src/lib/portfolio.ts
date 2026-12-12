import { dayOf, holdingValue } from './money'
import type { FixedDeposit, Holding } from './types'

const DAY_MS = 86_400_000

export type AssetType = 'in-stock' | 'us-stock' | 'mutual-fund' | 'fd'
export const ASSET_TYPES: AssetType[] = ['in-stock', 'us-stock', 'mutual-fund', 'fd']
export type TabId = 'all' | AssetType

export interface Gain {
  amount: number // same minor units as the inputs; negative for a loss
  pct: number | null // one decimal; null when nothing was invested
}

// Percentage to one decimal. Nothing invested means no percentage to show, never a division by zero.
export function gainLoss(value: number, invested: number): Gain {
  const amount = value - invested
  if (invested <= 0) return { amount, pct: null }
  const tenths = Math.round((Math.abs(amount) * 1000) / invested)
  return { amount, pct: (amount < 0 ? -tenths : tenths) / 10 }
}

// Cents x paise per cent (INR per USD, to paise) = paise. The rate is held as integer paise so the product stays
// integer until one final divide; half a paise rounds up.
export function usdToPaise(cents: number, usdInr: number): number {
  const ratePaise = Math.round(usdInr * 100)
  return Math.round((cents * ratePaise) / 100)
}

// Cost in the holding's own currency (paise or cents).
export function costOf(h: Holding): number {
  return Math.round(h.quantity * h.buyPrice)
}

export interface Money {
  value: number // paise
  invested: number // paise
}

// US holdings use the current rate for both value and cost, so the gain is not affected by FX moves between buy and now.
export function holdingInr(h: Holding, usdInr: number): Money {
  const value = holdingValue(h)
  const invested = costOf(h)
  if (h.kind !== 'us-stock') return { value, invested }
  return { value: usdToPaise(value, usdInr), invested: usdToPaise(invested, usdInr) }
}

// Whole days from the as-of date to maturity (negative once matured).
export function daysToMaturity(fd: FixedDeposit, asOf: string): number {
  return Math.round((Date.parse(fd.maturityDate) - Date.parse(`${asOf}T00:00:00Z`)) / DAY_MS)
}

export interface TypeTotal extends Money {
  count: number
}

export interface PortfolioSummary {
  value: number // paise, FDs at principal
  byType: Record<AssetType, TypeTotal>
  gain: Gain // stocks and funds only; FDs sit at principal and have no gain
}

export function summarize(i: { holdings: Holding[]; fds: FixedDeposit[]; usdInr: number }): PortfolioSummary {
  const byType = Object.fromEntries(ASSET_TYPES.map(t => [t, { value: 0, invested: 0, count: 0 }])) as Record<AssetType, TypeTotal>
  const add = (t: AssetType, m: Money) => {
    byType[t].value += m.value
    byType[t].invested += m.invested
    byType[t].count += 1
  }
  for (const h of i.holdings) add(h.kind, holdingInr(h, i.usdInr))
  for (const f of i.fds) add('fd', { value: f.principal, invested: f.principal })

  const market = (['in-stock', 'us-stock', 'mutual-fund'] as const).map(t => byType[t])
  const marketValue = market.reduce((s, t) => s + t.value, 0)
  const marketInvested = market.reduce((s, t) => s + t.invested, 0)
  return {
    value: ASSET_TYPES.reduce((s, t) => s + byType[t].value, 0),
    byType,
    gain: gainLoss(marketValue, marketInvested),
  }
}

export interface Contributor {
  id: string
  name: string
  type: AssetType
  gain: Gain // paise
}

// Each holding's gain in rupees (US holdings converted), for ranking.
export function contributions(holdings: Holding[], usdInr: number): Contributor[] {
  return holdings.map(h => {
    const m = holdingInr(h, usdInr)
    return { id: h.id, name: h.name, type: h.kind, gain: gainLoss(m.value, m.invested) }
  })
}

// Largest absolute gain first, losses included; ties broken by id so the order is stable.
export function topContributors(items: Contributor[], n: number): Contributor[] {
  return [...items]
    .sort((a, b) => Math.abs(b.gain.amount) - Math.abs(a.gain.amount) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, n)
}

export interface Point {
  date: string // YYYY-MM-DD
  value: number // paise
}

const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

// holding.history is daily and its last entry is priceDate, so entry i is (length - 1 - i) days before it.
// With no history at all, the current value is drawn flat from priceDate to the as-of date.
export function historyPoints(h: Holding, usdInr: number, asOf: string): Point[] {
  const n = h.history.length
  if (n === 0) {
    const value = holdingInr(h, usdInr).value
    return [
      { date: h.priceDate, value },
      { date: asOf, value },
    ]
  }
  const end = Date.parse(`${h.priceDate}T00:00:00Z`)
  return h.history.map((v, i) => ({
    date: isoOf(end - (n - 1 - i) * DAY_MS),
    value: h.kind === 'us-stock' ? usdToPaise(v, usdInr) : v,
  }))
}

// Principal from the start date to the as-of date. Interest is not added, matching the totals.
export function fdPoints(fd: FixedDeposit, asOf: string): Point[] {
  return [
    { date: fd.startDate, value: fd.principal },
    { date: asOf, value: fd.principal },
  ]
}

// Adds date-sorted series over every date from the earliest one. A series counts its first known value before
// its first point (a shortcut: a holding looks held before its first price; upgrade with real purchase dates),
// then its last known value after each point. An empty series counts as 0.
export function sumSeries(series: Point[][]): Point[] {
  const live = series.filter(s => s.length > 0)
  if (live.length === 0) return []
  const dates = [...new Set(live.flat().map(p => p.date))].sort()
  const cursors = live.map(points => ({ next: 0, value: points[0].value }))
  return dates.map(date => {
    let total = 0
    live.forEach((points, k) => {
      const c = cursors[k]
      while (c.next < points.length && points[c.next].date <= date) {
        c.value = points[c.next].value
        c.next += 1
      }
      total += c.value
    })
    return { date, value: total }
  })
}

// The chart for one tab: that tab's holdings and, on All and Fixed deposits, the FDs. Its last point is the tab total.
export function chartSeries(i: {
  holdings: Holding[]
  fds: FixedDeposit[]
  usdInr: number
  asOf: string
  tab: TabId
}): Point[] {
  const holdings = i.holdings.filter(h => i.tab === 'all' || h.kind === i.tab)
  const fds = i.tab === 'all' || i.tab === 'fd' ? i.fds : []
  return sumSeries([...holdings.map(h => historyPoints(h, i.usdInr, i.asOf)), ...fds.map(f => fdPoints(f, i.asOf))])
}

export type Range = '1M' | '3M' | '1Y' | 'ALL'
export const RANGES: Range[] = ['1M', '3M', '1Y', 'ALL']

// Points from the range's start up to the as-of date. A shorter history returns whatever exists.
export function inRange(points: Point[], range: Range, asOf: string): Point[] {
  if (range === 'ALL') return points
  const months = range === '1M' ? 1 : range === '3M' ? 3 : 12
  const [y, m, d] = asOf.split('-').map(Number)
  const cutoff = isoOf(dayOf(y, m - 1 - months, d))
  return points.filter(p => p.date >= cutoff)
}
