import { describe, expect, it } from 'vitest'
import { rateChanged, readFx } from '@/lib/fx'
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
  it('takes the fetched rate whenever it differs', () => {
    expect(rateChanged({ rate: 84.25, date: '2026-12-01' }, { rate: 92.31, date: '2026-12-18' })).toBe(true)
    // a new account's built-in rate is stamped with its creation day, after the bank's last working day
    expect(rateChanged({ rate: 84.25, date: '2026-12-21' }, { rate: 92.31, date: '2026-12-18' })).toBe(true)
    expect(rateChanged({ rate: 92.31, date: '2026-12-18' }, { rate: 92.31, date: '2026-12-18' })).toBe(false)
  })
  it('updates the saved rate in the store', () => {
    const s = { ...sampleState(new Date(2026, 11, 21)), usdInr: { rate: 84.25, date: '2026-12-21' } }
    expect(orbyReducer(s, { type: 'setUsdInr', rate: 92.31, date: '2026-12-18' }).usdInr).toEqual({ rate: 92.31, date: '2026-12-18' })
    expect(orbyReducer(s, { type: 'setUsdInr', rate: 9999, date: '2026-12-18' })).toBe(s)
  })
})

describe('/api/fx', () => {
  it('answers in a shape the app accepts', async () => {
    const { GET } = await import('@/app/api/fx/route')
    const feed = { amount: 1, base: 'USD', date: '2026-12-18', rates: { INR: 92.31 } }
    const real = globalThis.fetch
    globalThis.fetch = (async () => Response.json(feed)) as typeof fetch
    try {
      expect(readFx(await (await GET()).json())).toEqual({ rate: 92.31, date: '2026-12-18' })
    } finally {
      globalThis.fetch = real
    }
  })
})
