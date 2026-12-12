import { describe, it, expect } from 'vitest'
import {
  costOf,
  daysToMaturity,
  fdPoints,
  gainLoss,
  historyPoints,
  holdingInr,
  inRange,
  sumSeries,
  summarize,
  usdToPaise,
  type Point,
} from '@/lib/portfolio'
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
    // 5 x $231.85 = 115925 cents, converted once at 84.25
    const h = holding({ kind: 'us-stock', quantity: 5, buyPrice: 18240, price: 23185 })
    expect(holdingInr(h, 84.25)).toEqual({
      value: usdToPaise(5 * 23185, 84.25),
      invested: usdToPaise(5 * 18240, 84.25),
    })
  })

  it('rounds fractional mutual fund units to whole paise', () => {
    // 152.3412 units x 7815 paise, rounded to whole paise
    const h = holding({ kind: 'mutual-fund', quantity: 152.3412, buyPrice: 6240, price: 7815 })
    expect(Number.isInteger(holdingInr(h, 84.25).value)).toBe(true)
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
    expect(historyPoints(h, 84.25)).toEqual([
      { date: '2026-12-11', value: 100 },
      { date: '2026-12-12', value: 110 },
      { date: '2026-12-13', value: 130 },
    ])
  })

  it('converts US history from cents to paise', () => {
    const h = holding({ kind: 'us-stock', quantity: 1, buyPrice: 100, price: 200, history: [10000, 20000] })
    expect(historyPoints(h, 80).map(p => p.value)).toEqual([800000, 1600000])
  })
})

describe('sumSeries', () => {
  it('starts where every series has begun, then carries the last known value forward', () => {
    const a: Point[] = [
      { date: '2026-12-01', value: 100 },
      { date: '2026-12-03', value: 300 },
    ]
    const b: Point[] = [
      { date: '2026-12-02', value: 50 },
      { date: '2026-12-03', value: 60 },
    ]
    // Before 12-02 b has no value yet, so the total starts on 12-02 instead of dipping by b's share.
    expect(sumSeries([a, b])).toEqual([
      { date: '2026-12-02', value: 150 }, // a carried forward
      { date: '2026-12-03', value: 360 },
    ])
  })

  it('never produces NaN when a series is empty', () => {
    const out = sumSeries([[], [{ date: '2026-12-01', value: 5 }]])
    expect(out).toEqual([{ date: '2026-12-01', value: 5 }])
    expect(out.every(p => Number.isFinite(p.value))).toBe(true)
  })

  it('returns an empty list when there is nothing', () => {
    expect(sumSeries([])).toEqual([])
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
})
