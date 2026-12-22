import { describe, expect, it } from 'vitest'
import { readLine } from '@/lib/say'

const TUE = new Date('2026-12-22T00:00:00Z')
const read = (s: string) => readLine(s, TUE)

describe('lines typed as they are said', () => {
  it.each([
    ['dentist tue 4pm', { title: 'Dentist', dates: ['2026-12-22'], start: '16:00' }],
    ['date night sat 7:30pm', { title: 'Date night', dates: ['2026-12-26'], start: '19:30' }],
    ['lunch with Sam 1pm', { title: 'Lunch with Sam', dates: ['2026-12-22'], start: '13:00' }],
    ['call mum tomorrow at 5', { title: 'Call mum', dates: ['2026-12-23'], start: '17:00' }],
    ['standup 9-9:30am tomorrow', { title: 'Standup', dates: ['2026-12-23'], start: '09:00', end: '09:30' }],
    ['workshop fri 11-1pm', { title: 'Workshop', dates: ['2026-12-25'], start: '11:00', end: '13:00' }],
    ['review from 3 to 5', { title: 'Review', dates: ['2026-12-22'], start: '15:00', end: '17:00' }],
    ['pay rent 5 jan', { title: 'Pay rent', dates: ['2027-01-05'] }],
    ['trip on Dec 28th', { title: 'Trip', dates: ['2026-12-28'] }],
    ['brunch on Sunday at noon', { title: 'Brunch', dates: ['2026-12-27'], start: '12:00' }],
    ['train 18:45 wednesday', { title: 'Train', dates: ['2026-12-23'], start: '18:45' }],
  ])('%s', (line, want) => expect(read(line)).toEqual({ start: undefined, end: undefined, ...want }))

  it('leaves lines without a day or time alone', () => {
    for (const s of ['Buy 2 shirts', 'Buy flowers', 'Run 5.30 km', 'Save ₹500 by 25%', 'Read chapter 12', 'Marinate the paneer'])
      expect(read(s)).toEqual({ title: s, dates: [], start: undefined, end: undefined })
  })
  it('repeats "every" for the next four weeks', () => {
    const gym = read('gym every mon wed fri 7am')
    expect(gym.title).toBe('Gym')
    expect(gym.start).toBe('07:00')
    expect(gym.dates).toHaveLength(12)
    expect(gym.dates.slice(0, 3)).toEqual(['2026-12-23', '2026-12-25', '2026-12-28'])
    expect(read('meds daily 8am').dates).toHaveLength(28)
  })
  it('puts a time alone on the day being looked at', () => {
    expect(readLine('tea 4pm', TUE, new Date('2026-12-31T00:00:00Z')).dates).toEqual(['2026-12-31'])
  })
  it('keeps the words when nothing else is left', () => expect(read('tomorrow').title).toBe('Tomorrow'))
})
