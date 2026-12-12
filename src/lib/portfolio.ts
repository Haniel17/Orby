import { dayOf, holdingValue } from './money'
import type { FixedDeposit, Holding } from './types'

const DAY_MS = 86_400_000

export type AssetType = 'in-stock' | 'us-stock' | 'mutual-fund' | 'fd'
export const ASSET_TYPES: AssetType[] = ['in-stock', 'us-stock', 'mutual-fund', 'fd']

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

// US cents x INR per USD = paise. Rounded once here, so totals never drift.
export function usdToPaise(cents: number, usdInr: number): number {
  return Math.round(cents * usdInr)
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

export interface Point {
  date: string // YYYY-MM-DD
  value: number // paise
}

const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

// holding.history is daily and its last entry is priceDate, so entry i is (length - 1 - i) days before it.
export function historyPoints(h: Holding, usdInr: number): Point[] {
  const end = Date.parse(`${h.priceDate}T00:00:00Z`)
  const n = h.history.length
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

// Adds date-sorted series from the first date every non-empty series has, so a series that has not started
// does not count as 0 and drag the total down. After that a series keeps its last known value.
export function sumSeries(series: Point[][]): Point[] {
  const live = series.filter(s => s.length > 0)
  if (live.length === 0) return []
  const start = live.reduce((latest, s) => (s[0].date > latest ? s[0].date : latest), '')
  const dates = [...new Set(live.flat().map(p => p.date))].filter(d => d >= start).sort()
  const cursors = live.map(() => ({ next: 0, value: 0 }))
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
