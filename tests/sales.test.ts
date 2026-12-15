import { describe, expect, it } from 'vitest'
import { applySale, checkSale, saleCash, saleLeft, sameCurrency, undoSale, type SaleInput } from '@/lib/investing'
import { netWorth } from '@/lib/money'
import { summarize } from '@/lib/portfolio'
import { orbyReducer } from '@/lib/store'
import { emptyState } from '@/lib/sample-data'
import { readState } from '@/lib/saved-state'
import type { Holding } from '@/lib/types'

const TODAY = '2026-12-13'
const aapl: Holding = {
  id: 'h-aapl',
  kind: 'us-stock',
  symbol: 'AAPL',
  name: 'Apple',
  quantity: 4,
  buyPrice: 18200, // cents
  price: 23450,
  priceDate: '2026-12-12',
  history: [72800, 93800],
}
const sell = (over: Partial<SaleInput> = {}): SaleInput => ({ holdingId: 'h-aapl', quantity: 4, price: 25000, date: TODAY, ...over })
const base = () => ({ ...emptyState(new Date(`${TODAY}T10:00:00Z`)), holdings: [aapl] })

describe('selling a holding', () => {
  it('refuses more than held, part shares, no price, a future day and Groww holdings', () => {
    expect(checkSale([aapl], sell({ quantity: 5 }), TODAY)).not.toBeNull()
    expect(checkSale([aapl], sell({ quantity: 1.5 }), TODAY)).not.toBeNull()
    expect(checkSale([aapl], sell({ price: 0 }), TODAY)).not.toBeNull()
    expect(checkSale([aapl], sell({ date: '2026-12-14' }), TODAY)).not.toBeNull()
    expect(checkSale([{ ...aapl, id: 'groww-AAPL' }], sell({ holdingId: 'groww-AAPL' }), TODAY)).not.toBeNull()
    expect(checkSale([aapl], sell(), TODAY)).toBeNull()
  })

  it('selling everything removes the holding, and undoing brings it back exactly', () => {
    const { holdings, sale } = applySale([aapl], sell(), 's1')
    expect(holdings).toEqual([])
    expect(saleLeft(sale)).toBe(100000)
    expect(undoSale(holdings, sale)).toEqual([aapl])
  })

  it('selling part keeps the average cost, takes the sale price and scales the value from that day', () => {
    const { holdings, sale } = applySale([aapl], sell({ quantity: 1 }), 's1')
    expect(holdings[0]).toMatchObject({ quantity: 3, buyPrice: 18200, price: 25000, priceDate: TODAY })
    expect(holdings[0].history.at(-1)).toBe(75000)
    expect(holdings[0].history.at(-2)).toBe(93800)
    expect(undoSale(holdings, sale)[0]).toMatchObject({ quantity: 4, buyPrice: 18200 })
  })
})

describe('sale money', () => {
  it('pays for new shares in the same currency, oldest sale first, and can be withdrawn', () => {
    let s = orbyReducer(base(), { type: 'sellHolding', id: 's1', today: TODAY, entry: sell() })
    const usd = (k: Holding['kind']) => sameCurrency(k, 'us-stock')
    expect(saleCash(s.sales!, usd)).toBe(100000)

    const msft = { kind: 'us-stock' as const, symbol: 'msft', name: 'Microsoft', quantity: 1, price: 40000, date: TODAY }
    // More than the purchase costs, or more than is left, is refused.
    expect(orbyReducer(s, { type: 'addPurchase', id: 'b0', today: TODAY, entry: msft, fromSales: 50000 })).toBe(s)
    s = orbyReducer(s, { type: 'addPurchase', id: 'b1', today: TODAY, entry: msft, fromSales: 40000 })
    expect(s.sales![0].uses).toEqual([{ symbol: 'MSFT', amount: 40000 }])
    expect(saleCash(s.sales!, usd)).toBe(60000)

    // Money that was used can't be undone away.
    expect(orbyReducer(s, { type: 'undoSale', id: 's1' })).toBe(s)

    s = orbyReducer(s, { type: 'withdrawSaleCash', kind: 'us-stock' })
    expect(saleCash(s.sales!, usd)).toBe(0)
  })

  it('money not yet used still counts in the portfolio and net worth, with no gain of its own', () => {
    const s = orbyReducer(base(), { type: 'sellHolding', id: 's1', today: TODAY, entry: sell() })
    const summary = summarize({ holdings: s.holdings, fds: [], usdInr: 84, sales: s.sales })
    expect(summary.byType['us-stock']).toMatchObject({ value: 8400000, invested: 8400000 })
    const nw = netWorth({ accounts: [], txns: [], holdings: s.holdings, fds: [], debts: [], usdInr: 84, sales: s.sales })
    expect(nw.parts.usStocksUsd).toBe(100000)
    expect(nw.total).toBe(8400000)
  })
})

describe('saving sales', () => {
  it('a state with sales, used and whole, loads back unchanged', () => {
    let s = orbyReducer(base(), { type: 'sellHolding', id: 's1', today: TODAY, entry: sell() })
    s = orbyReducer(s, { type: 'withdrawSaleCash', kind: 'us-stock' })
    const read = readState(JSON.stringify(s))
    expect(read.recovered).toBe(false)
    expect(read.state.sales).toEqual(s.sales)
  })
})
