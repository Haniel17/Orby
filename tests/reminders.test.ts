import { describe, it, expect } from 'vitest'
import { dueMails, isTimeZone, zonedMinute } from '@/lib/reminders'
import { readState } from '@/lib/saved-state'
import { emptyState, type OrbyState } from '@/lib/sample-data'
import { orbyReducer } from '@/lib/store'

const SITE = 'https://orby.example'
// 16 Dec 2026 in India (UTC+05:30); `ist('09:00')` is that wall-clock minute as a real instant.
const ist = (hhmm: string, day = '2026-12-16') => new Date(`${day}T${hhmm}:00+05:30`)

function person(extra: Partial<OrbyState> = {}): OrbyState {
  const s = emptyState(new Date('2026-12-16T00:00:00Z'), { name: 'Asha' })
  return { ...s, modules: { ...s.modules, work: false }, timezone: 'Asia/Kolkata', ...extra }
}
const keys = (s: OrbyState, at: Date) => dueMails(s, at, SITE).map(m => m.key)

describe('reminder emails', () => {
  it('reads the wall clock in the person’s own zone', () => {
    expect(zonedMinute(ist('09:05'), 'Asia/Kolkata')).toEqual({ date: '2026-12-16', minute: '2026-12-16T09:05' })
    expect(zonedMinute(ist('09:05'), 'America/New_York').minute).toBe('2026-12-15T22:35')
    expect(isTimeZone('Asia/Kolkata')).toBe(true)
    expect(isTimeZone('Mars/Olympus')).toBe(false)
  })

  it('sends a task reminder once its local time passes, for up to a day, and never for done tasks', () => {
    const s = person({
      tasks: [
        { id: 't1', title: 'Call mum', done: false, createdAt: '2026-12-16', remindAt: '2026-12-16T09:00' },
        { id: 't2', title: 'Old one', done: false, createdAt: '2026-12-10', remindAt: '2026-12-14T09:00' },
        { id: 't3', title: 'Done one', done: true, createdAt: '2026-12-16', remindAt: '2026-12-16T08:00' },
      ],
    })
    expect(keys(s, ist('06:59'))).toEqual([])
    expect(keys(s, ist('09:00'))).toContain('task:t1:2026-12-16T09:00')
    expect(keys(s, ist('09:00'))).not.toContain('task:t2:2026-12-14T09:00')
    expect(keys(s, ist('09:00')).some(k => k.startsWith('task:t3'))).toBe(false)
    expect(keys(s, ist('09:00', '2026-12-17'))).not.toContain('task:t1:2026-12-16T09:00')
  })

  it('warns about a subscription inside its reminder window, keyed by the bill date, from 07:00', () => {
    const s = person({
      commitments: [
        {
          id: 'c1',
          name: 'Netflix\nBcc: x@y.z',
          group: 'subscriptions',
          amount: 64900,
          dueDay: 18,
          accountId: 'a1',
          paid: {},
          remindDays: 2,
        },
      ],
    })
    expect(keys(s, ist('06:30'))).toEqual([])
    const [mail] = dueMails(s, ist('08:00'), SITE).filter(m => m.key.startsWith('sub:'))
    expect(mail.key).toBe('sub:c1:2026-12-18')
    expect(mail.subject).not.toMatch(/\n/)
    expect(mail.subject).toContain('bills in 2 days')
  })

  it('sends the morning plan between 07:00 and noon only when something is planned', () => {
    const quiet = person()
    expect(keys(quiet, ist('07:30'))).toEqual([])
    const busy = person({ tasks: [{ id: 't1', title: 'Pay rent', done: false, createdAt: '2026-12-15', due: '2026-12-16' }] })
    expect(keys(busy, ist('07:30'))).toEqual(['digest:2026-12-16'])
    expect(dueMails(busy, ist('07:30'), SITE)[0].text).toContain('To do  Pay rent')
    expect(keys(busy, ist('12:30'))).toEqual([])
  })

  it('sends nothing when switched off or before a device has saved its zone', () => {
    const tasks = [{ id: 't1', title: 'Call mum', done: false, createdAt: '2026-12-16', remindAt: '2026-12-16T09:00' }]
    expect(keys(person({ tasks, emailReminders: false }), ist('09:00'))).toEqual([])
    expect(keys(person({ tasks, timezone: undefined }), ist('09:00'))).toEqual([])
  })

  it('keeps the zone and the switch through the store and a save', () => {
    let s = orbyReducer(person({ timezone: undefined }), { type: 'setTimezone', timezone: 'Asia/Kolkata' })
    expect(orbyReducer(s, { type: 'setTimezone', timezone: 'Nowhere/Else' })).toBe(s)
    s = orbyReducer(s, { type: 'setEmailReminders', on: false })
    const loaded = readState(JSON.stringify(s))
    expect(loaded.recovered).toBe(false)
    expect(loaded.state.timezone).toBe('Asia/Kolkata')
    expect(loaded.state.emailReminders).toBe(false)
    expect(orbyReducer(s, { type: 'setEmailReminders', on: true }).emailReminders).toBeUndefined()
    expect(readState(JSON.stringify({ ...s, timezone: 'Nowhere/Else' })).recovered).toBe(true)
  })
})

describe('spending alert emails', () => {
  it('sends each alert once it is morning, keyed so it goes out once', () => {
    const s = person({
      budgets: { food: 10_000_00 },
      txns: [{ id: 'x', date: '2026-12-10', amount: 9_000_00, type: 'expense', accountId: 'a', category: 'food' }],
    })
    expect(keys(s, ist('06:30'))).not.toContain('alert:budget:food:2026-12:80')
    expect(keys(s, ist('08:00'))).toContain('alert:budget:food:2026-12:80')
    expect(keys({ ...s, emailReminders: false }, ist('08:00'))).toEqual([])
  })
})
