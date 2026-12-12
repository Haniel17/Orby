import { describe, it, expect } from 'vitest'
import {
  chartSeries,
  contributions,
  costOf,
  daysToMaturity,
  fdPoints,
  gainLoss,
  historyPoints,
  holdingInr,
  inRange,
  sumSeries,
  summarize,
  topContributors,
  type Contributor,
  type Point,
} from '@/lib/portfolio'
import { usdToPaise } from '@/lib/money'
import type { FixedDeposit, Holding } from '@/lib/types'

const holding = (over: Partial<Holding> & Pick<Holding, 'kind' | 'quantity' | 'buyPrice' | 'price'>): Holding => ({
  id: 'h',
  symbol: 'SYM',
  name: 'Name',
  priceDate: '2026-12-13',
  history: [],
  ...over,
})

const fd = (over: Partial<FixedDeposit> = {}): FixedDeposit => ({
  id: 'fd',
  bank: 'SBI',
  principal: 10000000,
  ratePct: 7.1,
  startDate: '2025-07-01',
  maturityDate: '2027-07-01',
  ...over,
})

describe('usdToPaise', () => {
  it('converts cents at the rate and rounds once to whole paise', () => {
    // $231.85 x 84.25 = Rs 19,533.3625 = 1953336.25 paise
    expect(usdToPaise(23185, 84.25)).toBe(1953336)
  })

  it('is exact for a whole-rate conversion', () => {
    expect(usdToPaise(100, 80)).toBe(8000)
  })

  it('rounds a product that ends in exactly half a paise up', () => {
    // 2 cents x 84.25 = 168.50 paise -> 169; 6 cents x 84.25 = 505.50 paise -> 506
    expect(usdToPaise(2, 84.25)).toBe(169)
    expect(usdToPaise(6, 84.25)).toBe(506)
  })

  it('rounds a product below half a paise down', () => {
    // 1 cent x 84.25 = 84.25 paise -> 84
    expect(usdToPaise(1, 84.25)).toBe(84)
  })

  it('keeps a four-decimal rate exact', () => {
    // 10000 cents x 84.2537 = 842537 paise exactly
    expect(usdToPaise(10000, 84.2537)).toBe(842537)
    // 1 cent x 84.2537 = 84.2537 paise -> 84
    expect(usdToPaise(1, 84.2537)).toBe(84)
  })

  it('keeps a half-paise tie exact at a non-two-decimal rate', () => {
    // 20 cents x 84.275 = 1685.5 paise -> 1686 (a tie, rounded up)
    expect(usdToPaise(20, 84.275)).toBe(1686)
  })
})

describe('gainLoss', () => {
  it('returns a signed amount and a percentage to one decimal', () => {
    expect(gainLoss(10, 3)).toEqual({ amount: 7, pct: 233.3 })
    expect(gainLoss(110, 100)).toEqual({ amount: 10, pct: 10 })
  })

  it('returns a negative amount and percentage for a loss', () => {
    expect(gainLoss(90, 100)).toEqual({ amount: -10, pct: -10 })
  })

  it('has no percentage when nothing was invested', () => {
    expect(gainLoss(0, 0)).toEqual({ amount: 0, pct: null })
    expect(gainLoss(500, 0)).toEqual({ amount: 500, pct: null })
  })
})

describe('holdingInr and costOf', () => {
  it('keeps Indian holdings in paise and computes cost from quantity and buy price', () => {
    const h = holding({ kind: 'in-stock', quantity: 10, buyPrice: 245000, price: 289040 })
    expect(costOf(h)).toBe(2450000)
    expect(holdingInr(h, 84.25)).toEqual({ value: 2890400, invested: 2450000 })
  })

  it('converts US holdings to paise at the current rate, rounded once', () => {
    const h = holding({ kind: 'us-stock', quantity: 5, buyPrice: 18240, price: 23185 })
    expect(holdingInr(h, 84.25)).toEqual({
      value: usdToPaise(5 * 23185, 84.25),
      invested: usdToPaise(5 * 18240, 84.25),
    })
  })

  it('rounds fractional mutual fund units to whole paise', () => {
    const h = holding({ kind: 'mutual-fund', quantity: 152.3412, buyPrice: 6240, price: 7815 })
    expect(holdingInr(h, 84.25).value).toBe(Math.round(152.3412 * 7815))
  })
})

describe('daysToMaturity', () => {
  it('counts whole days from today to maturity', () => {
    expect(daysToMaturity(fd({ maturityDate: '2026-12-23' }), '2026-12-13')).toBe(10)
  })

  it('is zero on the maturity day and negative after it', () => {
    expect(daysToMaturity(fd({ maturityDate: '2026-12-13' }), '2026-12-13')).toBe(0)
    expect(daysToMaturity(fd({ maturityDate: '2026-12-10' }), '2026-12-13')).toBe(-3)
  })
})

describe('summarize', () => {
  it('totals each type in paise, counts FDs at principal and converts US stocks', () => {
    const holdings = [
      holding({ id: 'a', kind: 'in-stock', quantity: 10, buyPrice: 245000, price: 289040 }),
      holding({ id: 'b', kind: 'us-stock', quantity: 5, buyPrice: 18240, price: 23185 }),
      holding({ id: 'c', kind: 'mutual-fund', quantity: 480.1275, buyPrice: 2480, price: 2836 }),
    ]
    const s = summarize({ holdings, fds: [fd()], usdInr: 84.25 })

    expect(s.byType['in-stock']).toEqual({ value: 2890400, invested: 2450000, count: 1 })
    expect(s.byType['us-stock'].value).toBe(usdToPaise(115925, 84.25))
    expect(s.byType['us-stock'].invested).toBe(usdToPaise(91200, 84.25))
    expect(s.byType['fd']).toEqual({ value: 10000000, invested: 10000000, count: 1 })
    expect(s.value).toBe(
      s.byType['in-stock'].value + s.byType['us-stock'].value + s.byType['mutual-fund'].value + 10000000,
    )
  })

  it('reports gain over stocks and funds only, so FDs at principal do not dilute it', () => {
    const holdings = [holding({ kind: 'in-stock', quantity: 10, buyPrice: 100000, price: 110000 })]
    const s = summarize({ holdings, fds: [fd()], usdInr: 84.25 })
    expect(s.gain).toEqual({ amount: 100000, pct: 10 })
  })

  it('has no percentage gain when there are no stocks or funds', () => {
    const s = summarize({ holdings: [], fds: [fd()], usdInr: 84.25 })
    expect(s.gain).toEqual({ amount: 0, pct: null })
    expect(s.value).toBe(10000000)
  })
})

describe('contributions and topContributors', () => {
  const holdings = [
    holding({ id: 'a', name: 'Alpha', kind: 'in-stock', quantity: 1, buyPrice: 10000, price: 10100 }), // +100
    holding({ id: 'b', name: 'Beta', kind: 'in-stock', quantity: 1, buyPrice: 10000, price: 9700 }), // -300
    holding({ id: 'c', name: 'Gamma', kind: 'mutual-fund', quantity: 1, buyPrice: 5000, price: 5050 }), // +50
    holding({ id: 'd', name: 'Delta', kind: 'us-stock', quantity: 1, buyPrice: 0, price: 100 }), // invested 0
  ]

  it('gives each holding its gain in paise, with US holdings converted', () => {
    const c = contributions(holdings, 84.25)
    expect(c.find(x => x.id === 'b')).toEqual({ id: 'b', name: 'Beta', type: 'in-stock', gain: { amount: -300, pct: -3 } })
    expect(c.find(x => x.id === 'd')?.gain).toEqual({ amount: usdToPaise(100, 84.25), pct: null })
  })

  it('ranks by absolute gain, largest first, losses included', () => {
    const top = topContributors(contributions(holdings, 84.25), 2)
    expect(top.map(x => x.id)).toEqual(['d', 'b'])
  })

  it('breaks ties by id so the order is stable', () => {
    const tied: Contributor[] = [
      { id: 'z', name: 'Z', type: 'in-stock', gain: { amount: 50, pct: 1 } },
      { id: 'a', name: 'A', type: 'in-stock', gain: { amount: -50, pct: -1 } },
    ]
    expect(topContributors(tied, 5).map(x => x.id)).toEqual(['a', 'z'])
  })
})

describe('historyPoints', () => {
  it('dates a daily history so the last value falls on priceDate', () => {
    const h = holding({
      kind: 'in-stock',
      quantity: 1,
      buyPrice: 100,
      price: 130,
      priceDate: '2026-12-13',
      history: [100, 110, 130],
    })
    expect(historyPoints(h, 84.25, '2026-12-13')).toEqual([
      { date: '2026-12-11', value: 100 },
      { date: '2026-12-12', value: 110 },
      { date: '2026-12-13', value: 130 },
    ])
  })

  it('converts US history from cents to paise', () => {
    const h = holding({ kind: 'us-stock', quantity: 1, buyPrice: 100, price: 200, history: [10000, 20000] })
    expect(historyPoints(h, 80, '2026-12-13').map(p => p.value)).toEqual([800000, 1600000])
  })

  it('draws a holding with no history flat at its current value from priceDate to as-of', () => {
    const h = holding({ kind: 'in-stock', quantity: 2, buyPrice: 100, price: 150, priceDate: '2026-12-10', history: [] })
    expect(historyPoints(h, 84.25, '2026-12-13')).toEqual([
      { date: '2026-12-10', value: 300 },
      { date: '2026-12-13', value: 300 },
    ])
  })
})

describe('fdPoints', () => {
  it('holds principal flat from the start date to the as-of date', () => {
    expect(fdPoints(fd({ startDate: '2026-07-01' }), '2026-12-13')).toEqual([
      { date: '2026-07-01', value: 10000000 },
      { date: '2026-12-13', value: 10000000 },
    ])
  })
})

describe('sumSeries', () => {
  it('counts a series as 0 before its first point, with no back-fill', () => {
    const a: Point[] = [
      { date: '2026-12-01', value: 100 },
      { date: '2026-12-03', value: 300 },
    ]
    const b: Point[] = [
      { date: '2026-12-02', value: 50 },
      { date: '2026-12-03', value: 60 },
    ]
    expect(sumSeries([a, b])).toEqual([
      { date: '2026-12-01', value: 100 }, // b has not started: 0
      { date: '2026-12-02', value: 150 },
      { date: '2026-12-03', value: 360 },
    ])
  })

  it('ignores empty series and never produces NaN', () => {
    const out = sumSeries([[], [{ date: '2026-12-01', value: 5 }]])
    expect(out).toEqual([{ date: '2026-12-01', value: 5 }])
    expect(out.every(p => Number.isFinite(p.value))).toBe(true)
  })

  it('returns an empty list when there is nothing', () => {
    expect(sumSeries([])).toEqual([])
  })
})

describe('chartSeries', () => {
  const asOf = '2026-12-13'
  const holdings = [
    holding({ id: 'a', kind: 'in-stock', quantity: 1, buyPrice: 100, price: 130, priceDate: asOf, history: [100, 110, 130] }),
    holding({ id: 'b', kind: 'us-stock', quantity: 1, buyPrice: 100, price: 20000, priceDate: '2026-12-10', history: [10000, 20000] }),
    holding({ id: 'c', kind: 'mutual-fund', quantity: 2, buyPrice: 100, price: 150, priceDate: asOf, history: [] }),
  ]
  const fds = [fd({ principal: 500, startDate: '2026-12-01', maturityDate: '2027-12-01' })]
  const summary = summarize({ holdings, fds, usdInr: 84.25 })

  it('plots everything on the All tab, ending at the headline total', () => {
    const pts = chartSeries({ holdings, fds, usdInr: 84.25, asOf, tab: 'all' })
    expect(pts[pts.length - 1]).toEqual({ date: asOf, value: summary.value })
  })

  it.each(['in-stock', 'us-stock', 'mutual-fund', 'fd'] as const)('plots only %s on its tab, ending at that tab total', tab => {
    const pts = chartSeries({ holdings, fds, usdInr: 84.25, asOf, tab })
    expect(pts[pts.length - 1].value).toBe(summary.byType[tab].value)
  })

  it('starts at the earliest date with only the series that have begun, and no pre-purchase value', () => {
    const pts = chartSeries({ holdings, fds, usdInr: 84.25, asOf, tab: 'all' })
    // FD starts 1 Dec; the holdings have no point until 9 or 11 Dec, so they contribute 0 before then.
    expect(pts[0]).toEqual({ date: '2026-12-01', value: 500 })
  })
})

describe('inRange', () => {
  const pts: Point[] = [
    { date: '2025-12-01', value: 1 },
    { date: '2026-11-01', value: 2 },
    { date: '2026-11-20', value: 3 },
    { date: '2026-12-13', value: 4 },
  ]

  it('keeps everything for ALL', () => {
    expect(inRange(pts, 'ALL', '2026-12-13')).toEqual(pts)
  })

  it('cuts 1M, 3M and 1Y from the as-of date', () => {
    expect(inRange(pts, '1M', '2026-12-13').map(p => p.value)).toEqual([3, 4])
    expect(inRange(pts, '3M', '2026-12-13').map(p => p.value)).toEqual([2, 3, 4])
    expect(inRange(pts, '1Y', '2026-12-13').map(p => p.value)).toEqual([2, 3, 4])
  })

  it('shows what exists when the history is shorter than the range', () => {
    const short: Point[] = [{ date: '2026-12-10', value: 9 }]
    expect(inRange(short, '1Y', '2026-12-13')).toEqual(short)
  })

  it('clamps the month when the as-of date is late in a month', () => {
    // 2026-03-31 minus 1 month is 2026-02-28 (not 2026-03-03).
    const p: Point[] = [
      { date: '2026-02-27', value: 1 },
      { date: '2026-02-28', value: 2 },
    ]
    expect(inRange(p, '1M', '2026-03-31').map(x => x.value)).toEqual([2])
  })

  it('handles a 29 February as-of date for 3M and 1Y', () => {
    // 2028 is a leap year. 3 months back is 29 Nov 2027; 1 year back has no 29 Feb 2027, so it clamps to 28 Feb 2027.
    const p: Point[] = [
      { date: '2027-02-27', value: 1 },
      { date: '2027-02-28', value: 2 },
      { date: '2027-11-28', value: 3 },
      { date: '2027-11-29', value: 4 },
      { date: '2028-02-29', value: 5 },
    ]
    expect(inRange(p, '3M', '2028-02-29').map(x => x.value)).toEqual([4, 5])
    expect(inRange(p, '1Y', '2028-02-29').map(x => x.value)).toEqual([2, 3, 4, 5])
  })
})
