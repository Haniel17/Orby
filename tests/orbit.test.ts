import { describe, expect, it } from 'vitest'
import {
  bump,
  changeIdea,
  dayScore,
  daysSince,
  EMPTY_ORBIT,
  habitStreak,
  isOrbit,
  logDay,
  mapSpots,
  nextMark,
  pathTo,
  slip,
  weekNumbers,
  type Idea,
  type Orbit,
  type Spot,
} from '@/lib/orbit'
import { emptyState, type OrbyState } from '@/lib/sample-data'
import { orbyReducer, readState } from '@/lib/store'

const TODAY = new Date('2026-12-22T00:00:00Z')
const D = '2026-12-22'
const with_ = (orbit: Partial<Orbit>, patch: Partial<OrbyState> = {}): OrbyState => ({
  ...emptyState(TODAY),
  ...patch,
  orbit: { ...EMPTY_ORBIT, ...orbit },
})
const kids = (n: number, below = 0): Idea[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `k${i}`,
    title: `K${i}`,
    kids: Array.from({ length: below }, (_, j) => ({ id: `k${i}-${j}`, title: 'g' })),
  }))

describe('orbit', () => {
  it('counts never go below zero or past a day', () => {
    let o = logDay(EMPTY_ORBIT, D, bump('water', -1))
    expect(o.days[D].water).toBe(0)
    o = logDay(o, D, bump('sleep', 99))
    expect(o.days[D].sleep).toBe(24)
  })
  it('scores only the parts that apply', () => {
    expect(dayScore(with_({}), D)).toBe(0)
    const all = with_({
      days: { [D]: { water: 8, sleep: 8, move: 45, mood: 3, energy: 3, line: 'ok', top: [{ text: 'a', done: true }] } },
    })
    expect(dayScore(all, D)).toBe(100)
    // A habit not yet ticked now counts.
    expect(dayScore({ ...all, orbit: { ...all.orbit!, habits: [{ id: 'h', name: 'h' }] } }, D)).toBeLessThan(100)
  })
  it('keeps a habit streak alive until today ends', () => {
    const on = { habits: ['h'] }
    const o = { ...EMPTY_ORBIT, days: { '2026-12-20': on, '2026-12-21': on } }
    expect(habitStreak(o, 'h', TODAY)).toBe(2)
    expect(habitStreak({ ...o, days: { ...o.days, [D]: on } }, 'h', TODAY)).toBe(3)
    expect(habitStreak({ ...o, days: { '2026-12-20': on } }, 'h', TODAY)).toBe(0)
  })
  it('starts over after a slip and keeps the best run', () => {
    const o = slip({ ...EMPTY_ORBIT, since: [{ id: 's', name: 'x', from: '2026-12-10', best: 9 }] }, 's', TODAY)
    expect(o.since[0]).toMatchObject({ from: D, best: 12 })
    expect(daysSince(D, TODAY)).toBe(0)
    expect([nextMark(6), nextMark(7), nextMark(200), nextMark(365)]).toEqual([7, 14, 365, 730])
  })
  it('adds up a week', () => {
    const s = with_(
      { days: { '2026-12-21': { water: 5, sleep: 7 }, [D]: { water: 3, sleep: 8, move: 20 }, '2026-12-14': { water: 9 } } },
      { planner: [{ id: 'p', date: D, title: 'x', kind: 'event', done: true }] },
    )
    expect(weekNumbers(s, new Date('2026-12-21T00:00:00Z'))).toMatchObject({ done: 1, planned: 1, water: 8, sleep: 7.5, move: 20 })
  })
  it('finds, renames and removes ideas at any depth', () => {
    const tree: Idea[] = [{ id: 'a', title: 'A', kids: [{ id: 'b', title: 'B', kids: [{ id: 'c', title: 'C' }] }] }]
    expect(pathTo(tree, 'c').map(i => i.id)).toEqual(['a', 'b', 'c'])
    expect(
      pathTo(
        changeIdea(tree, 'c', i => ({ ...i, title: 'Z' })),
        'c',
      )[2].title,
    ).toBe('Z')
    expect(
      pathTo(
        changeIdea(tree, 'b', () => null),
        'c',
      ),
    ).toEqual([])
  })
  it('lays the map out without anything overlapping', () => {
    const size = (s: Spot) => (s.r ? { w: s.r, h: s.r } : { w: s.w! / 2, h: 22 })
    const clash = (a: Spot, b: Spot) =>
      a.r && b.r
        ? Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r
        : Math.abs(a.x - b.x) < size(a).w + size(b).w && Math.abs(a.y - b.y) < size(a).h + size(b).h
    const centre = { id: 'me', title: 'Me' }
    const maps = [true, false].flatMap(narrow => [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => mapSpots(centre, kids(n), undefined, narrow)),
      ...[1, 2, 5].map(n => mapSpots(centre, [], { id: 'o', title: 'O', kids: kids(n, 3) }, narrow)),
    ])
    for (const spots of maps)
      spots.forEach((a, i) => spots.slice(i + 1).forEach(b => expect(clash(a, b), `${a.id} ${b.id} of ${spots.length}`).toBe(false)))
  })
  it('refuses a change that would not load again, and reloads one that does', () => {
    const s = emptyState(TODAY)
    const save = (change: (o: Orbit) => Orbit) => orbyReducer(s, { type: 'orbit', change })
    expect(save(o => ({ ...o, wheel: [11] }))).toBe(s)
    expect(save(o => logDay(o, D, () => ({ line: 'x'.repeat(281) })))).toBe(s)
    const ok = save(o => logDay(o, D, () => ({ mood: 4 })))
    expect(readState(JSON.stringify(ok))).toEqual({ state: ok, recovered: false })
    expect(isOrbit({ ...EMPTY_ORBIT, days: { nope: {} } })).toBe(false)
  })
})
