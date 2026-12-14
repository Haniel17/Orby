import { describe, expect, it } from 'vitest'
import { activity, deviceName, sign, toAdminUser, verify } from '@/lib/admin'
import { FRESH_MS, isFresh } from '@/lib/passkey'

const SECRET = 'test-secret'
const NOW = Date.parse('2026-12-14T10:00:00Z')

describe('admin unlock tokens', () => {
  const token = sign({ u: 'owner', k: 'unlock', e: NOW + 60_000 }, SECRET)

  it('accepts its own unlock for the same person before it ends', () => {
    expect(verify(token, 'unlock', 'owner', SECRET, NOW)).not.toBeNull()
  })

  it('refuses a changed, expired, misused or wrongly signed token', () => {
    const [body, sig] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ u: 'owner', k: 'unlock', e: NOW + 9e9 })).toString('base64url')
    expect(verify(`${forged}.${sig}`, 'unlock', 'owner', SECRET, NOW)).toBeNull()
    expect(verify(token, 'unlock', 'owner', SECRET, NOW + 60_001)).toBeNull()
    expect(verify(token, 'unlock', 'someone-else', SECRET, NOW)).toBeNull()
    expect(verify(token, 'challenge', 'owner', SECRET, NOW)).toBeNull()
    expect(verify(token, 'unlock', 'owner', 'other-secret', NOW)).toBeNull()
    expect(verify(body, 'unlock', 'owner', SECRET, NOW)).toBeNull()
    expect(verify(undefined, 'unlock', 'owner', SECRET, NOW)).toBeNull()
  })
})

describe('admin profiles', () => {
  it('names devices from their browser text', () => {
    expect(
      deviceName(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1',
      ),
    ).toBe('Safari on iPhone')
    expect(
      deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'),
    ).toBe('Chrome on Mac')
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36 Edg/140.0')).toBe(
      'Edge on Windows',
    )
    expect(deviceName(null)).toBe('Unknown device')
  })

  it('sorts people by how recently they were seen', () => {
    expect(activity(new Date(NOW - 2 * 86_400_000).toISOString(), NOW)).toBe('Active')
    expect(activity(new Date(NOW - 20 * 86_400_000).toISOString(), NOW)).toBe('Quiet')
    expect(activity(null, NOW)).toBe('Inactive')
  })

  it('builds a profile from counts only, with modules on unless turned off', () => {
    const u = toAdminUser(
      {
        id: 'u1',
        name: ' Asha ',
        email: 'asha@example.com',
        emailVerified: true,
        createdAt: '2026-12-01T00:00:00Z',
        lastSeen: '2026-12-13T00:00:00Z',
        sessions: '2',
        agents: ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Safari/604.1', 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0) Safari/604.1'],
        providers: ['credential'],
        revision: '14',
        bytes: 4096,
        modules: { debts: true, investments: false },
        theme: 'dark',
        txns: 31,
        accounts: 2,
      },
      NOW,
    )
    expect(u.name).toBe('Asha')
    expect(u.activity).toBe('Active')
    expect(u.devices).toEqual(['Safari on iPhone'])
    expect(u.signIn).toEqual(['Email and password'])
    expect(u.saves).toBe(14)
    expect(u.sizeKb).toBe(4)
    expect(u.theme).toBe('Dark')
    expect(u.modules).not.toContain('Investments')
    expect(u.modules).toContain('Tasks')
    expect(u.counts.transactions).toBe(31)
    for (const k of ['amount', 'balance', 'salary', 'note', 'photo', 'ipAddress']) expect(u).not.toHaveProperty(k)
  })

  it('shows someone who has not set up Orby yet', () => {
    const u = toAdminUser({ id: 'u2', name: '', email: 'x@example.com', createdAt: '2026-12-14T00:00:00Z' }, NOW)
    expect(u.setUp).toBe(false)
    expect(u.modules).toEqual([])
    expect(u.name).toBe('No name')
    expect(u.theme).toBe('Light') // light is the default look
  })
})

describe('app lock', () => {
  const secret = 'test-secret'
  it('keeps the app unlock and the admin unlock apart', () => {
    const app = sign({ u: 'u1', k: 'app', e: Date.now() + 60_000 }, secret)
    expect(verify(app, 'app', 'u1', secret)).not.toBeNull()
    // A password sign-in earns an app unlock; it must never open the admin page, and the other way round.
    expect(verify(app, 'unlock', 'u1', secret)).toBeNull()
    const admin = sign({ u: 'u1', k: 'unlock', e: Date.now() + 60_000 }, secret)
    expect(verify(admin, 'app', 'u1', secret)).toBeNull()
    expect(verify(app, 'app', 'u2', secret)).toBeNull()
  })

  it('counts a password sign-in as fresh for five minutes only', () => {
    const now = Date.parse('2026-12-14T10:00:00Z')
    expect(isFresh(new Date(now - 60_000), now)).toBe(true)
    expect(isFresh(new Date(now - FRESH_MS + 1), now)).toBe(true)
    expect(isFresh(new Date(now - FRESH_MS), now)).toBe(false)
    expect(isFresh('2026-12-13T10:00:00Z', now)).toBe(false)
    expect(isFresh(new Date(now + 60_000), now)).toBe(false) // a clock from the future is not trusted
    expect(isFresh('not a date', now)).toBe(false)
  })
})
