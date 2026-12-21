import { describe, expect, it } from 'vitest'
import { hashPin, isPin, lockDue, makeLock, pinMatches } from '../src/lib/app-lock'
import { isLock, readState } from '../src/lib/saved-state'
import { sampleState } from '../src/lib/sample-data'
import { orbyReducer } from '../src/lib/store'

describe('app lock', () => {
  it('accepts 4 to 6 digits only', () => {
    expect(isPin('1234')).toBe(true)
    expect(isPin('123456')).toBe(true)
    expect(isPin('123')).toBe(false)
    expect(isPin('12a4')).toBe(false)
  })
  it('keeps a salted hash, never the PIN, and checks it', async () => {
    const s = await makeLock('2468', 60)
    expect(JSON.stringify(s)).not.toContain('2468')
    expect(s.len).toBe(4)
    expect(await pinMatches('2468', s)).toBe(true)
    expect(await pinMatches('2469', s)).toBe(false)
    const other = await makeLock('2468', 60)
    expect(other.hash).not.toBe(s.hash) // fresh salt each time
    expect(await hashPin('2468', s.salt)).toBe(s.hash)
  })
  it('locks again only after the chosen time away', () => {
    expect(lockDue(null, 10_000, 0)).toBe(false)
    expect(lockDue(1000, 1000, 0)).toBe(true)
    expect(lockDue(0, 59_999, 60)).toBe(false)
    expect(lockDue(0, 60_000, 60)).toBe(true)
  })
})

describe('the lock saved with the account', () => {
  const lock = { v: 1 as const, salt: 'c2FsdA==', hash: 'aGFzaA==', len: 4, after: 60 }
  it('is checked like every other saved field', () => {
    expect(isLock(lock)).toBe(true)
    expect(isLock({ ...lock, len: 5 })).toBe(false)
    expect(isLock({ ...lock, after: 30 })).toBe(false)
    expect(isLock({ ...lock, cred: 'device-only' })).toBe(false) // Face ID stays on the device
    expect(readState(JSON.stringify({ ...sampleState(new Date(2026, 11, 21)), lock })).recovered).toBe(false)
    expect(readState(JSON.stringify({ ...sampleState(new Date(2026, 11, 21)), lock: { pin: '1234' } })).recovered).toBe(true)
  })
  it('is turned on, changed and off through the store', () => {
    const s = sampleState(new Date(2026, 11, 21))
    const on = orbyReducer(s, { type: 'setLock', lock })
    expect(on.lock).toEqual(lock)
    expect('lock' in orbyReducer(on, { type: 'setLock', lock: null })).toBe(false)
    expect(orbyReducer(s, { type: 'setLock', lock: { ...lock, len: 9 } })).toBe(s)
  })
})
