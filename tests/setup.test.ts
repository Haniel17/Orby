import { describe, expect, it } from 'vitest'
import { emptyState } from '@/lib/sample-data'
import { orbyReducer, readState } from '@/lib/store'

const base = emptyState(new Date(Date.UTC(2026, 11, 22)), { name: 'Asha' })
const saved = (s: object) => readState(JSON.stringify(s))

describe('first setup', () => {
  it('is asked for only when the account says so, and is gone for good once finished', () => {
    expect(saved(base).state.setup).toBeUndefined() // accounts from before setup existed never see it
    const fresh = saved({ ...base, setup: 'new' })
    expect([fresh.recovered, fresh.state.setup]).toEqual([false, 'new'])
    const done = saved(orbyReducer(fresh.state, { type: 'setSetup', setup: undefined }))
    expect([done.recovered, 'setup' in done.state]).toEqual([false, false])
    expect(saved({ ...base, setup: 'later' }).recovered).toBe(true)
  })
  it('saves payday and the monthly saving, and refuses a day or amount that can’t be', () => {
    const s = orbyReducer(base, { type: 'setPay', payday: 28, setAside: 500_000 })
    expect([s.payday, s.savings, saved(s).recovered]).toEqual([28, { mode: 'amount', value: 500_000 }, false])
    for (const [payday, setAside] of [
      [0, 0],
      [32, 0],
      [1.5, 0],
      [1, -1],
      [1, 0.5],
    ])
      expect(orbyReducer(base, { type: 'setPay', payday, setAside })).toBe(base)
  })
  it('lets Trail be turned off', () => {
    const s = saved(orbyReducer(base, { type: 'setModule', key: 'trail', on: false }))
    expect([s.recovered, s.state.modules.trail]).toEqual([false, false])
  })
})
