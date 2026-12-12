import { describe, it, expect } from 'vitest'
import { scheduleError, shiftsBetween } from '@/lib/schedule'
import type { SchedulePattern } from '@/lib/types'

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const weekdays: SchedulePattern = { kind: 'weekly', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' }
const rotation = (on: number, off: number, anchor: string): SchedulePattern => ({
  kind: 'rotation',
  on,
  off,
  anchor,
  start: '07:00',
  end: '15:00',
})

describe('shiftsBetween weekly', () => {
  it('gives Monday to Friday over a week, 2026-12-14 is the first', () => {
    const shifts = shiftsBetween(weekdays, utc('2026-12-14'), utc('2026-12-20'))
    expect(shifts).toHaveLength(5)
    expect(shifts[0]).toEqual({ date: '2026-12-14', start: '09:00', end: '18:00' })
    expect(shifts.map(s => s.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'])
  })

  it('gives an overnight shift on its start date only', () => {
    const night: SchedulePattern = { kind: 'weekly', days: [1], start: '22:00', end: '06:00' }
    expect(shiftsBetween(night, utc('2026-12-14'), utc('2026-12-14'))).toEqual([
      { date: '2026-12-14', start: '22:00', end: '06:00' },
    ])
  })

  it('gives nothing for an empty day list', () => {
    expect(shiftsBetween({ kind: 'weekly', days: [], start: '09:00', end: '18:00' }, utc('2026-12-14'), utc('2026-12-20'))).toEqual([])
  })
})

describe('shiftsBetween rotation', () => {
  it('gives 4 on and 2 off from an anchor on the first day of the range', () => {
    const shifts = shiftsBetween(rotation(4, 2, '2026-12-01'), utc('2026-12-01'), utc('2026-12-10'))
    expect(shifts.map(s => s.date)).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
    ])
    expect(shifts[0]).toEqual({ date: '2026-12-01', start: '07:00', end: '15:00' })
  })

  it('carries the cycle across a month boundary', () => {
    // Anchor 28 Dec: on 28, 29, 30; off 31 and 1 Jan; on 2, 3, 4 Jan.
    const shifts = shiftsBetween(rotation(3, 2, '2026-12-28'), utc('2026-12-30'), utc('2027-01-04'))
    expect(shifts.map(s => s.date)).toEqual(['2026-12-30', '2027-01-02', '2027-01-03', '2027-01-04'])
  })

  it('counts from an anchor in the future, before the anchor too', () => {
    // Anchor 10 Jan 2027: on 10 and 11, off 12, then on 13 and 14 and so on; before the anchor the cycle runs back.
    const shifts = shiftsBetween(rotation(2, 1, '2027-01-10'), utc('2027-01-01'), utc('2027-01-12'))
    expect(shifts.map(s => s.date)).toEqual([
      '2027-01-01',
      '2027-01-02',
      '2027-01-04',
      '2027-01-05',
      '2027-01-07',
      '2027-01-08',
      '2027-01-10',
      '2027-01-11',
    ])
  })
})

describe('shiftsBetween range', () => {
  it('returns nothing when the range is backwards', () => {
    expect(shiftsBetween(weekdays, utc('2026-12-20'), utc('2026-12-14'))).toEqual([])
  })

  it('treats the range as inclusive of both ends', () => {
    expect(shiftsBetween(weekdays, utc('2026-12-14'), utc('2026-12-14'))).toHaveLength(1)
  })
})

describe('scheduleError', () => {
  it('accepts the patterns the editor can produce', () => {
    expect(scheduleError(weekdays)).toBeNull()
    expect(scheduleError({ kind: 'weekly', days: [1], start: '22:00', end: '06:00' })).toBeNull()
    expect(scheduleError(rotation(4, 2, '2026-12-01'))).toBeNull()
  })

  it('refuses weekly with no days, a bad day number or a zero-length shift', () => {
    expect(scheduleError({ kind: 'weekly', days: [], start: '09:00', end: '18:00' })).not.toBeNull()
    expect(scheduleError({ kind: 'weekly', days: [7], start: '09:00', end: '18:00' })).not.toBeNull()
    expect(scheduleError({ kind: 'weekly', days: [1], start: '09:00', end: '09:00' })).not.toBeNull()
  })

  it('refuses bad times and rotations with zero days or an impossible anchor', () => {
    expect(scheduleError({ kind: 'weekly', days: [1], start: '9am', end: '18:00' })).not.toBeNull()
    expect(scheduleError(rotation(0, 2, '2026-12-01'))).not.toBeNull()
    expect(scheduleError(rotation(4, 0, '2026-12-01'))).not.toBeNull()
    expect(scheduleError(rotation(4, 2, '2026-02-30'))).not.toBeNull()
  })
})
