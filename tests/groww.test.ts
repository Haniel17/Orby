import { describe, expect, it } from 'vitest'
import { nextTokenExpiry, toFunds, toHoldings } from '@/lib/groww'
import { orbyReducer, withGroww, type GrowwFeed } from '@/lib/store'
import { sampleState } from '@/lib/sample-data'
import { totp } from '@/lib/totp'

// RFC 6238 appendix B: key "12345678901234567890" (base32 below), SHA-1, 8 digits.
const RFC_KEY = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'

describe('totp', () => {
  it('matches the RFC 6238 test vectors', () => {
    expect(totp(RFC_KEY, 59_000, 8)).toBe('94287082')
    expect(totp(RFC_KEY, 1_111_111_109_000, 8)).toBe('07081804')
    expect(totp(RFC_KEY, 20_000_000_000_000, 8)).toBe('65353130')
  })
  it('gives six digits by default and ignores spaces and case', () => {
    expect(totp('gezd gnbv gy3t qojq gezd gnbv gy3t qojq', 59_000)).toBe('287082')
  })
  it('rejects a key that is not base32', () => {
    expect(() => totp('not-a-key!', 0)).toThrow()
  })
})

describe('nextTokenExpiry', () => {
  it('ends tokens five minutes before the next 6 AM IST', () => {
    const before = Date.UTC(2026, 11, 13, 0, 0) // 5:30 AM IST
    expect(nextTokenExpiry(before)).toBe(Date.UTC(2026, 11, 13, 0, 25))
    const after = Date.UTC(2026, 11, 13, 10, 0) // 3:30 PM IST
    expect(nextTokenExpiry(after)).toBe(Date.UTC(2026, 11, 14, 0, 25))
  })
})

describe('toHoldings', () => {
  const raw = [
    { isin: 'INE002A01018', trading_symbol: 'RELIANCE', quantity: 10, average_price: 2400.5 },
    { isin: 'INE467B01029', trading_symbol: 'TCS', quantity: 2, average_price: 3500 },
    { isin: 'X', trading_symbol: 'GONE', quantity: 0, average_price: 10 },
  ]
  it('converts rupees to paise, prefers NSE, falls back to cost, drops empty holdings', () => {
    const h = toHoldings(raw, { NSE_RELIANCE: 2500.25, BSE_RELIANCE: 1 }, '2026-12-13')
    expect(h.map(x => x.symbol)).toEqual(['RELIANCE', 'TCS']) // biggest first
    expect(h[0]).toMatchObject({ id: 'groww-INE002A01018', kind: 'in-stock', quantity: 10, buyPrice: 240050, price: 250025 })
    expect(h[1]).toMatchObject({ buyPrice: 350000, price: 350000, priceDate: '2026-12-13', history: [] })
  })
})

describe('withGroww', () => {
  const s = sampleState()
  it('takes Indian stocks from Groww, keeps hand-entered US stocks and funds, and leaves the rest alone', () => {
    const groww = toHoldings([{ isin: 'I', trading_symbol: 'INFY', quantity: 1, average_price: 1500 }], {}, '2026-12-13')
    const merged = withGroww(s, { status: 'ok', at: 0, holdings: groww, livePrices: false, funds: null, positions: null, orders: null })
    expect(merged.holdings).toEqual([...groww, ...s.holdings.filter(h => h.kind !== 'in-stock')])
    expect(merged.holdings.some(h => h.kind === 'us-stock') && merged.holdings.some(h => h.kind === 'mutual-fund')).toBe(true)
    expect({ ...merged, holdings: s.holdings }).toEqual(s)
  })
  it('leaves state alone when Groww is off, loading or failing', () => {
    for (const feed of [{ status: 'off' }, { status: 'loading' }, { status: 'error', message: 'x' }] as GrowwFeed[]) {
      expect(withGroww(s, feed)).toBe(s)
    }
  })
})

describe('toFunds', () => {
  it('reads cash, delivery balance and margin used in rupees and returns paise', () => {
    expect(toFunds({ clear_cash: 1520.5, net_margin_used: 10, equity_margin_details: { cnc_balance_available: 1500.25 } })).toEqual({
      cash: 152050,
      available: 150025,
      used: 1000,
    })
  })
  it('gives null when Groww sent nothing', () => {
    expect(toFunds(undefined)).toBeNull()
  })
})

describe('prices typed in for Groww holdings', () => {
  it('stand in for Groww’s price until cleared, keeping Groww’s quantity and cost', () => {
    const base = { ...sampleState(new Date('2026-12-13T00:00:00Z')), holdings: [] }
    const feedHolding = {
      id: 'groww-INE009A01021',
      kind: 'in-stock' as const,
      symbol: 'INFY',
      name: 'Infosys',
      quantity: 4,
      buyPrice: 150000,
      price: 150000,
      priceDate: '2026-12-13',
      history: [],
    }
    const feed = { status: 'ok' as const, at: 0, holdings: [feedHolding], livePrices: false }
    const priced = orbyReducer(base, { type: 'setGrowwPrice', id: feedHolding.id, today: '2026-12-13', price: 165000 })!
    const merged = withGroww(priced, feed as never).holdings[0]
    expect(merged).toMatchObject({ quantity: 4, buyPrice: 150000, price: 165000 })
    const cleared = orbyReducer(priced, { type: 'setGrowwPrice', id: feedHolding.id, today: '2026-12-13', price: null })!
    expect(withGroww(cleared, feed as never).holdings[0].price).toBe(150000)
  })
  it('refuses a price for anything that is not a Groww holding, or a bad amount', () => {
    const base = sampleState(new Date('2026-12-13T00:00:00Z'))
    expect(orbyReducer(base, { type: 'setGrowwPrice', id: 'h1', today: '2026-12-13', price: 100 })).toBe(base)
    expect(orbyReducer(base, { type: 'setGrowwPrice', id: 'groww-X', today: '2026-12-13', price: 0 })).toBe(base)
  })
})
