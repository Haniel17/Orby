import { describe, expect, it } from 'vitest'
import { hashPin, isPin, lockDue, makeLock, pinMatches } from '../src/lib/app-lock'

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
