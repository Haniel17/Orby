import { describe, expect, it } from 'vitest'
import { istDay, minutesOfDay, sessions, status, untilLabel, whenLabel } from '@/lib/markets'

const ist = (iso: string) => Date.parse(`${iso}+05:30`)
const hm = (t: number) => {
  const m = minutesOfDay(t)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

describe('market hours on Indian time', () => {
  it('runs NSE 9:15–3:30 and the US 8 pm–2:30 am in American winter', () => {
    const day = istDay(ist('2026-12-14T12:00:00')) // a Monday
    const s = sessions(day.start, day.end)
    const nse = s.find(x => x.market === 'nse')!
    expect([hm(nse.start), hm(nse.end)]).toEqual(['9:15', '15:30'])
    const us = s.filter(x => x.market === 'us').at(-1)!
    expect([hm(us.start), hm(us.end)]).toEqual(['20:00', '2:30'])
  })

  it('moves the US an hour earlier in American summer', () => {
    const day = istDay(ist('2026-07-15T12:00:00'))
    const us = sessions(day.start, day.end)
      .filter(x => x.market === 'us')
      .at(-1)!
    expect([hm(us.start), hm(us.end)]).toEqual(['19:00', '1:30'])
  })

  it('carries Friday night’s US session into Saturday morning, then nothing until Monday', () => {
    const sat = istDay(ist('2026-12-19T12:00:00'))
    const s = sessions(sat.start, sat.end)
    expect(s.map(x => x.market)).toEqual(['us'])
    expect(hm(s[0].end)).toBe('2:30')
    expect(status('nse', ist('2026-12-19T12:00:00'))).toEqual({ market: 'nse', open: false, at: ist('2026-12-21T09:15:00') })
  })

  it('says when an open market closes and when a shut one opens', () => {
    expect(status('nse', ist('2026-12-14T10:00:00'))).toEqual({ market: 'nse', open: true, at: ist('2026-12-14T15:30:00') })
    expect(status('us', ist('2026-12-14T10:00:00'))).toEqual({ market: 'us', open: false, at: ist('2026-12-14T20:00:00') })
    expect(status('us', ist('2026-12-15T01:00:00'))).toEqual({ market: 'us', open: true, at: ist('2026-12-15T02:30:00') })
  })

  it('writes countdowns and times briefly', () => {
    expect(untilLabel(125 * 60_000)).toBe('2h 5m')
    expect(untilLabel(45 * 60_000)).toBe('45m')
    expect(untilLabel((2 * 1440 + 60) * 60_000)).toBe('2d 1h')
    const now = ist('2026-12-14T16:00:00')
    expect(whenLabel(ist('2026-12-14T20:00:00'), now)).toBe('8:00 pm')
    expect(whenLabel(ist('2026-12-15T09:15:00'), now)).toBe('tomorrow 9:15 am')
  })
})
