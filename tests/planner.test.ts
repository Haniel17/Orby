import { describe, it, expect } from 'vitest'
import { checkPlannerInput, itemsOn, layoutDay, monthWeeks, addDays, splitClusters, type PlanItem } from '@/lib/planner'
import { orbyReducer, sampleState } from '@/lib/store'

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const base = { date: '2026-12-14', title: 'Dentist', kind: 'event' as const }

describe('checkPlannerInput', () => {
  it('accepts a titled entry on a date, with or without times', () => {
    expect(checkPlannerInput(base)).toBeNull()
    expect(checkPlannerInput({ ...base, start: '13:00', end: '14:00' })).toBeNull()
  })

  it('requires a title after trimming and caps it at 120 characters', () => {
    expect(checkPlannerInput({ ...base, title: '   ' })?.field).toBe('title')
    expect(checkPlannerInput({ ...base, title: 'a'.repeat(120) })).toBeNull()
    expect(checkPlannerInput({ ...base, title: 'a'.repeat(121) })?.field).toBe('title')
  })

  it('refuses dates that are not real calendar days', () => {
    expect(checkPlannerInput({ ...base, date: '2026-02-30' })?.field).toBe('date')
    expect(checkPlannerInput({ ...base, date: '14/12/2026' })?.field).toBe('date')
  })

  it('needs a start before an end, and the end after the start', () => {
    expect(checkPlannerInput({ ...base, end: '14:00' })?.field).toBe('end')
    expect(checkPlannerInput({ ...base, start: '14:00', end: '13:00' })?.field).toBe('end')
    expect(checkPlannerInput({ ...base, start: '14:00', end: '14:00' })?.field).toBe('end')
    expect(checkPlannerInput({ ...base, start: '9am' })?.field).toBe('start')
  })
})

describe('layoutDay', () => {
  it('gives an entry its own lane when nothing overlaps it', () => {
    const l = layoutDay([{ id: 'a', start: 540, end: 600 }])
    expect(l.get('a')).toMatchObject({ lane: 0, lanes: 1 })
  })

  it('puts overlapping entries side by side', () => {
    const l = layoutDay([
      { id: 'a', start: 540, end: 660 },
      { id: 'b', start: 600, end: 720 },
    ])
    expect(l.get('a')).toMatchObject({ lane: 0, lanes: 2 })
    expect(l.get('b')).toMatchObject({ lane: 1, lanes: 2 })
  })

  it('counts the widest overlap in a cluster and treats touching entries as separate', () => {
    const l = layoutDay([
      { id: 'a', start: 540, end: 600 },
      { id: 'b', start: 540, end: 600 },
      { id: 'c', start: 570, end: 630 },
      { id: 'd', start: 600, end: 660 },
    ])
    expect(l.get('a')?.lanes).toBe(3)
    expect(l.get('c')?.lanes).toBe(3)
    // d starts exactly when a and b end, so it reuses a lane and is not a third column at that point.
    expect(l.get('d')?.lanes).toBe(3)
    const apart = layoutDay([
      { id: 'x', start: 540, end: 600 },
      { id: 'y', start: 600, end: 660 },
    ])
    expect(apart.get('y')).toMatchObject({ lane: 0, lanes: 1 })
    expect(apart.get('y')?.cluster).not.toBe(apart.get('x')?.cluster)
  })

  it('numbers clusters in time order so the screen can group them', () => {
    const l = layoutDay([
      { id: 'a', start: 540, end: 600 },
      { id: 'b', start: 540, end: 600 },
      { id: 'c', start: 900, end: 960 },
      { id: 'd', start: 900, end: 930 },
    ])
    expect(l.get('a')?.cluster).toBe(0)
    expect(l.get('c')?.cluster).toBe(1)
    expect(l.get('d')).toMatchObject({ lanes: 2, cluster: 1 })
  })

  it('reports more than three columns when four items overlap at once', () => {
    const four = [1, 2, 3, 4].map(i => ({ id: `e${i}`, start: 600, end: 660 }))
    expect(layoutDay(four).get('e1')?.lanes).toBe(4)
  })
})

describe('splitClusters', () => {
  const ev = (key: string, start: string, end: string): PlanItem => ({ key, kind: 'event', title: key, start, end, entryId: key })

  it('sends a cluster wider than the lane cap to over and keeps the rest in fit', () => {
    const items = [
      ev('a', '10:00', '10:30'),
      ev('b', '10:00', '10:30'),
      ev('c', '10:00', '10:30'),
      ev('d', '10:00', '10:30'),
      ev('solo', '12:00', '13:00'),
    ]
    const { fit, over } = splitClusters(items, 3)
    expect(over).toHaveLength(1)
    expect(over[0].map(s => s.item.key).sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(fit.map(s => s.item.key)).toEqual(['solo'])
  })

  it('keeps a cluster that fits the cap in fit with its minute span', () => {
    const { fit, over } = splitClusters([ev('x', '09:00', '09:30'), ev('y', '09:00', '10:00')], 2)
    expect(over).toEqual([])
    expect(fit.find(s => s.item.key === 'y')).toMatchObject({ start: 540, end: 600 })
  })
})

describe('monthWeeks', () => {
  it('lays out December 2026 Monday-first, with blanks before the 1st and after the 31st', () => {
    // 1 December 2026 is a Tuesday, so the first row has one blank.
    const weeks = monthWeeks(utc('2026-12-13'))
    expect(weeks).toHaveLength(5)
    expect(weeks.every(w => w.length === 7)).toBe(true)
    expect(weeks[0][0]).toBeNull()
    expect(weeks[0][1]?.toISOString().slice(0, 10)).toBe('2026-12-01')
    expect(weeks[4].slice(4)).toEqual([null, null, null])
    expect(weeks[4][3]?.toISOString().slice(0, 10)).toBe('2026-12-31')
  })
})

describe('addDays', () => {
  it('moves across month and year ends in UTC', () => {
    expect(addDays(utc('2026-12-31'), 1).toISOString().slice(0, 10)).toBe('2027-01-01')
    expect(addDays(utc('2026-12-01'), -7).toISOString().slice(0, 10)).toBe('2026-11-24')
  })
})

describe('itemsOn', () => {
  const FIXED = new Date('2026-12-13T10:00:00Z')

  it('lists entries, the work shift and dues for the day, and carries an overnight shift into the next morning', () => {
    const s = sampleState(FIXED)
    const state = {
      ...s,
      schedule: { kind: 'weekly' as const, days: [1], start: '22:00', end: '06:00' },
      planner: [{ id: 'e1', date: '2026-12-14', title: 'Dentist', kind: 'event' as const, start: '13:00', end: '14:00' }],
      commitments: [{ ...s.commitments[0], dueDay: 14 }],
      debts: [{ ...s.debts[0], dueDay: 15 }],
    }
    const monday = itemsOn(state, utc('2026-12-14'))
    expect(monday.map(i => i.kind)).toEqual(['due', 'event', 'shift'])
    expect(monday.find(i => i.kind === 'shift')).toMatchObject({ start: '22:00', end: '06:00' })

    const tuesday = itemsOn(state, utc('2026-12-15'))
    expect(tuesday.filter(i => i.kind === 'due').map(i => i.title)).toEqual(['Car loan due'])
    expect(tuesday.find(i => i.start === '00:00' && i.kind === 'shift')).toMatchObject({ end: '06:00' })
  })

  it('hides debt dues when the debts module is off', () => {
    const s = sampleState(FIXED)
    const state = { ...s, modules: { ...s.modules, debts: false }, debts: [{ ...s.debts[0], dueDay: 15 }], commitments: [] }
    expect(itemsOn(state, utc('2026-12-15')).filter(i => i.kind === 'due')).toEqual([])
  })
  it('leaves out work shifts when the work module is off', () => {
    const s = sampleState(FIXED)
    const state = {
      ...s,
      modules: { ...s.modules, work: false },
      schedule: { kind: 'weekly' as const, days: [1], start: '09:00', end: '17:00' },
    }
    expect(itemsOn(state, utc('2026-12-14')).some(i => i.kind === 'shift')).toBe(false)
  })

  it('a holiday has no shift of its own, while last night’s shift still runs into it; tapping again undoes it', () => {
    const s = { ...sampleState(FIXED), schedule: { kind: 'weekly' as const, days: [1, 2], start: '22:00', end: '06:00' } }
    const off = orbyReducer(s, { type: 'toggleHoliday', date: '2026-12-15' })
    expect(off.holidays).toEqual(['2026-12-15'])
    const tuesday = itemsOn(off, utc('2026-12-15')).filter(i => i.kind === 'shift')
    expect(tuesday.map(i => i.title)).toEqual(['Holiday, no work shift', 'Work shift, continued'])
    expect(itemsOn(off, utc('2026-12-14')).some(i => i.title === 'Work shift')).toBe(true)
    expect(orbyReducer(off, { type: 'toggleHoliday', date: '2026-12-15' }).holidays).toEqual([])
    expect(orbyReducer(s, { type: 'toggleHoliday', date: '2026-02-30' })).toBe(s)
  })
})
