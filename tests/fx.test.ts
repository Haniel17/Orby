import { describe, expect, it } from 'vitest'
import { newerRate, readFx } from '@/lib/fx'
import { orbyReducer } from '@/lib/store'
import { sampleState } from '@/lib/sample-data'

describe('daily USD rate', () => {
  it('reads a good answer and refuses broken ones', () => {
    expect(readFx({ amount: 1, base: 'USD', date: '2026-12-18', rates: { INR: 92.31 } })).toEqual({ rate: 92.31, date: '2026-12-18' })
    expect(readFx({ date: '2026-12-18', rates: { INR: 0 } })).toBeNull()
    expect(readFx({ date: '2026-12-18', rates: { INR: '92' } })).toBeNull()
    expect(readFx({ date: 'yesterday', rates: { INR: 92 } })).toBeNull()
    expect(readFx(null)).toBeNull()
  })
  it('only moves forward', () => {
    expect(newerRate({ rate: 84.25, date: '2026-12-01' }, { rate: 92.31, date: '2026-12-18' })).toBe(true)
    expect(newerRate({ rate: 92.31, date: '2026-12-18' }, { rate: 92.31, date: '2026-12-18' })).toBe(false)
    expect(newerRate({ rate: 92.31, date: '2026-12-18' }, { rate: 90, date: '2026-12-10' })).toBe(false)
  })
  it('updates the saved rate in the store', () => {
    const s = { ...sampleState(new Date(2026, 11, 1)), usdInr: { rate: 84.25, date: '2026-12-01' } }
    expect(orbyReducer(s, { type: 'setUsdInr', rate: 92.31, date: '2026-12-18' }).usdInr).toEqual({ rate: 92.31, date: '2026-12-18' })
    expect(orbyReducer(s, { type: 'setUsdInr', rate: 9999, date: '2026-12-18' })).toBe(s)
  })
})
