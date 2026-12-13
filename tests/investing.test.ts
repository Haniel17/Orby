import { describe, expect, it } from 'vitest'
import {
  applyPurchase,
  checkFd,
  checkPurchase,
  matchingHolding,
  toFd,
  updatePrice,
  type FdInput,
  type PurchaseInput,
} from '@/lib/investing'
import { historyPoints } from '@/lib/portfolio'
import { holdingValue } from '@/lib/money'
import type { Holding } from '@/lib/types'

const TODAY = '2026-12-13'
const buy = (over: Partial<PurchaseInput> = {}): PurchaseInput => ({
  kind: 'in-stock',
  symbol: 'infy',
  name: 'Infosys',
  quantity: 5,
  price: 160000,
  date: TODAY,
  ...over,
})
const held = (over: Partial<Holding> = {}): Holding => ({
  id: 'h1',
  kind: 'in-stock',
  symbol: 'INFY',
  name: 'Infosys',
  quantity: 10,
  buyPrice: 150000,
  price: 170000,
  priceDate: TODAY,
  history: [1_600_000, 1_650_000, 1_700_000], // 11, 12 and 13 Dec at 10 shares
  ...over,
})

describe('checkPurchase', () => {
  it('accepts a whole purchase', () => {
    expect(checkPurchase(buy(), TODAY)).toBeNull()
  })
  it('refuses a bad symbol, quantity, price or date', () => {
    expect(checkPurchase(buy({ symbol: '  ' }), TODAY)).toMatch(/symbol/)
    expect(checkPurchase(buy({ symbol: 'BAD SYMBOL' }), TODAY)).toMatch(/symbol/)
    expect(checkPurchase(buy({ quantity: 0 }), TODAY)).toMatch(/how many/)
    expect(checkPurchase(buy({ quantity: 1.5 }), TODAY)).toMatch(/whole/)
    expect(checkPurchase(buy({ price: 0 }), TODAY)).toMatch(/price/)
    expect(checkPurchase(buy({ price: 12.5 }), TODAY)).toMatch(/price/)
    expect(checkPurchase(buy({ date: '2026-12-14' }), TODAY)).toMatch(/today or earlier/)
    expect(checkPurchase(buy({ date: '2026-02-31' }), TODAY)).toMatch(/today or earlier/)
  })
  it('allows fractional fund units', () => {
    expect(checkPurchase(buy({ kind: 'mutual-fund', symbol: 'FLEXI-CAP', quantity: 12.3456 }), TODAY)).toBeNull()
  })
})

describe('applyPurchase', () => {
  it('adds a new symbol at its purchase price, upper-cased, named by symbol when no name is given', () => {
    const [h] = applyPurchase([], buy({ name: ' ', date: '2026-12-01' }), 'new')
    expect(h).toEqual({
      id: 'new',
      kind: 'in-stock',
      symbol: 'INFY',
      name: 'INFY',
      quantity: 5,
      buyPrice: 160000,
      price: 160000,
      priceDate: '2026-12-01',
      history: [],
    })
  })

  it('keeps US and Indian holdings of the same symbol apart', () => {
    const out = applyPurchase([held()], buy({ kind: 'us-stock' }), 'us')
    expect(out).toHaveLength(2)
  })

  it('adds to a held symbol: quantity up, buy price averaged, history scaled from the purchase day', () => {
    const [h] = applyPurchase([held()], buy({ symbol: 'Infy', quantity: 5, price: 180000, date: '2026-12-12' }), 'ignored')
    expect(h.id).toBe('h1')
    expect(h.quantity).toBe(15)
    expect(h.buyPrice).toBe(Math.round((10 * 150000 + 5 * 180000) / 15))
    expect(h.price).toBe(170000)
    // 11 Dec is before the purchase and stays; 12 and 13 Dec now count 15 shares.
    expect(h.history).toEqual([1_600_000, 2_475_000, 2_550_000])
    expect(h.history.at(-1)).toBe(holdingValue(h))
  })

  it('makes a purchase after the last price the newest price, holding the old value through the gap', () => {
    const old = held({ priceDate: '2026-12-10', history: [1_650_000, 1_700_000] })
    const [h] = applyPurchase([old], buy({ quantity: 10, price: 175000, date: '2026-12-13' }), 'x')
    expect(h.priceDate).toBe('2026-12-13')
    expect(h.price).toBe(175000)
    expect(h.history).toEqual([1_650_000, 1_700_000, 1_700_000, 1_700_000, 3_500_000])
    expect(h.history.at(-1)).toBe(holdingValue(h))
    // The chart's dates still line up: the series ends on the new price date.
    expect(historyPoints(h, 84, TODAY).at(-1)).toEqual({ date: '2026-12-13', value: 3_500_000 })
    expect(historyPoints(h, 84, TODAY)[0].date).toBe('2026-12-09')
  })

  it('keeps the first day of a holding that had no history', () => {
    const old = held({ priceDate: '2026-12-11', history: [] })
    const [h] = applyPurchase([old], buy({ quantity: 10, price: 175000, date: '2026-12-13' }), 'x')
    expect(historyPoints(h, 84, TODAY)[0]).toEqual({ date: '2026-12-11', value: 1_700_000 })
  })

  it('matches holdings by kind and symbol, ignoring case and spaces', () => {
    expect(matchingHolding([held()], 'in-stock', ' infy ')?.id).toBe('h1')
    expect(matchingHolding([held()], 'mutual-fund', 'INFY')).toBeUndefined()
  })
})

describe('checkFd and toFd', () => {
  const fd = (over: Partial<FdInput> = {}): FdInput => ({
    bank: ' Axis ',
    principal: 10_000_000,
    ratePct: 7.105,
    startDate: '2026-01-01',
    maturityDate: '2027-01-01',
    ...over,
  })
  it('accepts a deposit and stores it tidied', () => {
    expect(checkFd(fd(), TODAY)).toBeNull()
    expect(toFd('f', fd())).toEqual({
      id: 'f',
      bank: 'Axis',
      principal: 10_000_000,
      ratePct: 7.11,
      startDate: '2026-01-01',
      maturityDate: '2027-01-01',
    })
  })
  it('refuses a missing bank, amount, rate or wrong dates', () => {
    expect(checkFd(fd({ bank: ' ' }), TODAY)).toMatch(/bank/)
    expect(checkFd(fd({ principal: 0 }), TODAY)).toMatch(/amount/)
    expect(checkFd(fd({ ratePct: 0 }), TODAY)).toMatch(/rate/)
    expect(checkFd(fd({ ratePct: 25 }), TODAY)).toMatch(/rate/)
    expect(checkFd(fd({ startDate: '2026-12-20', maturityDate: '2027-12-20' }), TODAY)).toMatch(/start/)
    expect(checkFd(fd({ maturityDate: '2026-01-01' }), TODAY)).toMatch(/maturity/)
  })
})

describe('updatePrice', () => {
  const aapl: Holding = {
    id: 'h1',
    kind: 'us-stock',
    symbol: 'AAPL',
    name: 'Apple',
    quantity: 2,
    buyPrice: 20000,
    price: 20000,
    priceDate: '2026-12-10',
    history: [],
  }
  it('moves the value to the new price and fills the days between with the last value', () => {
    const h = updatePrice(aapl, 23000, '2026-12-13')
    expect(h.price).toBe(23000)
    expect(h.priceDate).toBe('2026-12-13')
    expect(h.history).toEqual([40000, 40000, 40000, 46000])
    expect(holdingValue(h)).toBe(46000)
    expect(h.buyPrice).toBe(20000)
  })
  it('replaces the value when priced twice on one day', () => {
    const once = updatePrice(aapl, 23000, '2026-12-13')
    expect(updatePrice(once, 21000, '2026-12-13').history).toEqual([40000, 40000, 40000, 42000])
  })
  it('ignores a price for an earlier day, zero, or a fraction of a cent', () => {
    expect(updatePrice(aapl, 23000, '2026-12-09')).toBe(aapl)
    expect(updatePrice(aapl, 0, '2026-12-13')).toBe(aapl)
    expect(updatePrice(aapl, 1.5, '2026-12-13')).toBe(aapl)
  })
})
