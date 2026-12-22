import { isIsoDate } from './schedule'
import { isPicture } from './photo'
import { addDays, isoOf } from './planner'
import { moduleOn, type OrbyState } from './sample-data'

// Orbit: the day, the ideas and the year around the money. Everything here is typed or tapped in by the person and
// saved with the rest of their data; screens are components/orbit-*.tsx.
export interface DayLog {
  water?: number // glasses
  sleep?: number // hours, in halves
  move?: number // minutes
  pages?: number
  breathe?: number // minutes
  mood?: number // 1-5
  energy?: number // 1-5
  line?: string // one line about the day
  habits?: string[] // ids ticked
  top?: { text: string; done: boolean }[] // up to three, in order
}
export interface Idea {
  id: string
  title: string
  kids?: Idea[]
}
export interface Book {
  id: string
  title: string
  by?: string
  pages?: number // unknown until typed in
  at: number // page reached
  note?: string
  done?: string // the day it was finished
}
export interface Orbit {
  days: Record<string, DayLog>
  habits: { id: string; name: string }[]
  since: { id: string; name: string; from: string; best: number }[] // days without something
  ideas: Idea[]
  focus?: string // the middle of the map
  book?: { title: string; goal: number } // before the shelf; read through shelfOf
  shelf?: Book[]
  pics?: { id: string; src: string; text: string }[] // the vision board
  ahead?: { id: string; name: string; date: string }[] // days to something
  word?: { year: number; text: string; goal?: string; step?: string; done?: boolean }
  wheel?: number[] // one 1-10 score per AREAS
}

export const EMPTY_ORBIT: Orbit = { days: {}, habits: [], since: [], ideas: [] }
export const WATER_GOAL = 8
export const SLEEP_GOAL = 8
export const MOVE_GOAL = 30
export const PAGES_GOAL = 20
export const MOODS = ['Rough', 'Low', 'Okay', 'Good', 'Great']
export const ENERGY = ['Empty', 'Low', 'Steady', 'High', 'Buzzing']
export const AREAS = ['Body', 'Mind', 'Work', 'Money', 'Love', 'Family', 'Fun', 'Growth']
export const TOP = ['The one thing', 'Then this', 'And this']
export const TEXT_MAX = 120
export const LINE_MAX = 280
export const HABITS_MAX = 12
export const IDEAS_MAX = 8 // around the middle; branches below them are not limited this tightly
const NODES_MAX = 400
const LIMITS = { water: 30, sleep: 24, move: 1440, pages: 2000, breathe: 600 }
export const BOOKS_MAX = 300
export const PAGES_MAX = 9999
export const PICS_MAX = 6
export const PIC_CHARS = 130_000 // a picture as text; opening Orby loads the whole board, so it stays small

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)
const text = (x: unknown, max = TEXT_MAX) => typeof x === 'string' && x.length <= max
const between = (x: unknown, lo: number, hi: number) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi
const list = (x: unknown, ok: (v: unknown) => boolean, max: number) => Array.isArray(x) && x.length <= max && x.every(ok)
const opt = (x: unknown, ok: (v: unknown) => boolean) => x === undefined || ok(x)

const isDay = (d: unknown) =>
  isObj(d) &&
  Object.entries(LIMITS).every(([k, hi]) => opt(d[k], v => between(v, 0, hi))) &&
  opt(d.mood, v => between(v, 1, 5)) &&
  opt(d.energy, v => between(v, 1, 5)) &&
  opt(d.line, v => text(v, LINE_MAX)) &&
  opt(d.habits, v => list(v, x => text(x), 100)) &&
  opt(d.top, v => list(v, x => isObj(x) && text(x.text) && typeof x.done === 'boolean', 3))

function countIdeas(xs: unknown, depth = 0): number {
  if (!Array.isArray(xs) || depth > 20) return Infinity
  let n = 0
  for (const x of xs) {
    if (!isObj(x) || !text(x.id) || !text(x.title)) return Infinity
    n += 1 + (x.kids === undefined ? 0 : countIdeas(x.kids, depth + 1))
  }
  return n
}

export function isOrbit(x: unknown): x is Orbit {
  return (
    isObj(x) &&
    isObj(x.days) &&
    Object.entries(x.days).every(([k, d]) => isIsoDate(k) && isDay(d)) &&
    list(x.habits, h => isObj(h) && text(h.id) && text(h.name), HABITS_MAX) &&
    list(x.since, s => isObj(s) && text(s.id) && text(s.name) && isIsoDate(s.from) && between(s.best, 0, 1e5), HABITS_MAX) &&
    countIdeas(x.ideas) <= NODES_MAX &&
    opt(x.focus, v => text(v)) &&
    opt(x.book, b => isObj(b) && text(b.title) && between(b.goal, 1, 2000)) &&
    opt(x.word, w => isObj(w) && between(w.year, 2000, 3000) && text(w.text) && opt(w.goal, v => text(v)) && opt(w.step, v => text(v))) &&
    opt(x.shelf, v =>
      list(
        v,
        b =>
          isObj(b) &&
          text(b.id) &&
          text(b.title) &&
          opt(b.by, t => text(t)) &&
          opt(b.pages, n => between(n, 1, PAGES_MAX)) &&
          between(b.at, 0, PAGES_MAX) &&
          opt(b.note, t => text(t, 2000)) &&
          opt(b.done, isIsoDate),
        BOOKS_MAX,
      ),
    ) &&
    opt(x.pics, v => list(v, p => isObj(p) && text(p.id) && text(p.text) && text(p.src, PIC_CHARS) && isPicture(p.src), PICS_MAX)) &&
    opt(x.ahead, v => list(v, a => isObj(a) && text(a.id) && text(a.name) && isIsoDate(a.date), HABITS_MAX)) &&
    opt(x.wheel, w => list(w, v => between(v, 1, 10), AREAS.length) && (w as number[]).length === AREAS.length)
  )
}

// Changes one day; a patch value of undefined clears that field.
export const logDay = (o: Orbit, date: string, patch: (d: DayLog) => DayLog): Orbit => ({
  ...o,
  days: { ...o.days, [date]: { ...o.days[date], ...patch(o.days[date] ?? {}) } },
})

// A counter moved by `by`, kept between zero and what a day can hold.
export const bump =
  (key: keyof typeof LIMITS, by: number) =>
  (d: DayLog): DayLog => ({
    [key]: Math.min(LIMITS[key], Math.max(0, (d[key] ?? 0) + by)),
  })

// Every book, with the one typed in before there was a shelf.
export const shelfOf = (o: Orbit): Book[] => [...(o.book ? [{ id: 'first', title: o.book.title, at: 0 }] : []), ...(o.shelf ?? [])]
export const changeShelf = (o: Orbit, change: (books: Book[]) => Book[]): Orbit => ({ ...o, book: undefined, shelf: change(shelfOf(o)) })
// Moves a book to a page; the pages turned count towards that day, and going back takes them off again.
export function readTo(o: Orbit, id: string, page: number, date: string): Orbit {
  const book = shelfOf(o).find(b => b.id === id)
  if (!book) return o
  const at = Math.min(book.pages ?? PAGES_MAX, Math.max(0, Math.round(page)))
  const moved = changeShelf(o, bs => bs.map(b => (b.id === id ? { ...b, at } : b)))
  return logDay(moved, date, bump('pages', at - book.at))
}
// Days until the last page at the pace of the past two weeks (or the daily goal, with nothing read yet).
export function daysToFinish(o: Orbit, book: Book, today: Date): number | null {
  if (!book.pages || book.at >= book.pages) return null
  const read = Array.from({ length: 14 }, (_, i) => o.days[isoOf(addDays(today, -i))]?.pages ?? 0).filter(Boolean)
  const pace = read.length ? read.reduce((a, b) => a + b, 0) / read.length : PAGES_GOAL
  return Math.ceil((book.pages - book.at) / pace)
}

export type Sky = 'dawn' | 'day' | 'dusk' | 'night'
export const skyAt = (hour: number): Sky => (hour < 5 ? 'night' : hour < 8 ? 'dawn' : hour < 17 ? 'day' : hour < 20 ? 'dusk' : 'night')

// Changes one line of the Top 3, keeping the other two in their places.
export const setTop =
  (i: number, patch: Partial<{ text: string; done: boolean }>) =>
  (d: DayLog): DayLog => ({
    top: TOP.map((_, k) => ({ ...(d.top?.[k] ?? { text: '', done: false }), ...(k === i ? patch : {}) })),
  })

// Where icon `i` of `count` stands on Home's dial when place `at` (which may be a fraction) is at the top: across and
// down from the middle on a ring of radius 1, and `near` 1 at the top falling to 0 one place away.
export function dialSpot(i: number, at: number, count: number) {
  const off = (((i - at) % count) + count) % count
  const away = off > count / 2 ? off - count : off
  const angle = (away / count) * 2 * Math.PI
  return { x: Math.sin(angle), y: -Math.cos(angle), near: Math.max(0, 1 - Math.abs(away)) }
}

export interface Part {
  key: 'top' | 'plan' | 'habits' | 'water' | 'sleep' | 'move' | 'read' | 'check' | 'line'
  label: string
  value: number // 0 to 1
}

// What makes up a day. Parts that don't apply (no habits, no book, nothing planned) are left out, not counted as missed.
export function dayParts(state: OrbyState, date: string): Part[] {
  const o = state.orbit ?? EMPTY_ORBIT
  const d = o.days[date] ?? {}
  const top = (d.top ?? []).filter(t => t.text)
  const plans = moduleOn(state.modules, 'planner') ? state.planner.filter(e => e.date === date) : []
  const ticked = o.habits.filter(h => d.habits?.includes(h.id)).length
  const share = (n: number, of: number) => (of > 0 ? Math.min(1, n / of) : 0)
  return [
    { key: 'top', label: 'Top 3', value: share(top.filter(t => t.done).length, top.length) },
    ...(plans.length ? [{ key: 'plan', label: 'Plan', value: share(plans.filter(p => p.done).length, plans.length) } as const] : []),
    ...(o.habits.length ? [{ key: 'habits', label: 'Habits', value: share(ticked, o.habits.length) } as const] : []),
    { key: 'water', label: 'Water', value: share(d.water ?? 0, WATER_GOAL) },
    { key: 'sleep', label: 'Sleep', value: share(d.sleep ?? 0, SLEEP_GOAL) },
    { key: 'move', label: 'Movement', value: share(d.move ?? 0, MOVE_GOAL) },
    ...(shelfOf(o).some(b => !b.done) ? [{ key: 'read', label: 'Reading', value: share(d.pages ?? 0, PAGES_GOAL) } as const] : []),
    { key: 'check', label: 'Check-in', value: (d.mood ? 0.5 : 0) + (d.energy ? 0.5 : 0) },
    { key: 'line', label: 'One line', value: d.line?.trim() ? 1 : 0 },
  ]
}
export function dayScore(state: OrbyState, date: string): number {
  const parts = dayParts(state, date)
  return Math.round((parts.reduce((a, p) => a + p.value, 0) / parts.length) * 100)
}

// Days in a row up to today, or yesterday while today is still open.
export function habitStreak(o: Orbit, id: string, today: Date): number {
  const on = (d: Date) => o.days[isoOf(d)]?.habits?.includes(id) ?? false
  let n = 0
  for (let d = on(today) ? today : addDays(today, -1); on(d); d = addDays(d, -1)) n++
  return n
}

export const daysSince = (from: string, today: Date) =>
  Math.max(0, Math.round((today.getTime() - Date.parse(`${from}T00:00:00Z`)) / 86_400_000))
// The next number worth reaching: 7, 14, 30 … then every whole year.
export const nextMark = (days: number) => [7, 14, 30, 60, 100, 180].find(m => m > days) ?? (Math.floor(days / 365) + 1) * 365
export const slip = (o: Orbit, id: string, today: Date): Orbit => ({
  ...o,
  since: o.since.map(s => (s.id === id ? { ...s, from: isoOf(today), best: Math.max(s.best, daysSince(s.from, today)) } : s)),
})

export interface WeekNumbers {
  done: number
  planned: number
  water: number
  sleep: number // average of the nights logged
  move: number
  pages: number
  habits: number
}
export function weekNumbers(state: OrbyState, monday: Date): WeekNumbers {
  const dates = Array.from({ length: 7 }, (_, i) => isoOf(addDays(monday, i)))
  const o = state.orbit ?? EMPTY_ORBIT
  const logs = dates.map(d => o.days[d] ?? {})
  const plans = state.planner.filter(e => dates.includes(e.date))
  const total = (f: (d: DayLog) => number) => logs.reduce((a, d) => a + f(d), 0)
  const nights = logs.filter(d => d.sleep)
  return {
    done: plans.filter(p => p.done).length,
    planned: plans.length,
    water: total(d => d.water ?? 0),
    sleep: nights.length ? Math.round((total(d => d.sleep ?? 0) / nights.length) * 10) / 10 : 0,
    move: total(d => d.move ?? 0),
    pages: total(d => d.pages ?? 0),
    habits: total(d => o.habits.filter(h => d.habits?.includes(h.id)).length),
  }
}

// The way down to an idea, itself last; empty when it is gone.
export function pathTo(ideas: Idea[], id: string): Idea[] {
  for (const i of ideas) {
    if (i.id === id) return [i]
    const below = pathTo(i.kids ?? [], id)
    if (below.length) return [i, ...below]
  }
  return []
}
// Replaces one idea, or removes it (and its branches) when `change` gives null.
export function changeIdea(ideas: Idea[], id: string, change: (i: Idea) => Idea | null): Idea[] {
  return ideas.flatMap(i => {
    const next = i.id === id ? change(i) : i.kids ? { ...i, kids: changeIdea(i.kids, id, change) } : i
    return next ?? []
  })
}

export interface Spot {
  id: string
  title: string
  kind: 'centre' | 'idea' | 'kid' | 'leaf'
  x: number
  y: number
  r?: number // bubbles
  w?: number // pills
  from?: string
  more: number // branches under it that are not drawn here
}
const PILL_H = 44
const ROW = 54

// Where everything sits, in the map's own units with the middle at 0,0. With nothing open the ideas circle the centre;
// with one open it is the centre, its branches fan out either side (or below, on a phone) and theirs beyond.
export function mapSpots(centre: { id: string; title: string }, ideas: Idea[], open: Idea | undefined, narrow: boolean): Spot[] {
  if (!open) {
    const n = ideas.length
    const [rx, ry] = narrow ? [118, 185] : [300, 185]
    return [
      { ...centre, kind: 'centre', x: 0, y: 0, r: narrow ? 58 : 82, more: 0 },
      ...ideas.map((i, k): Spot => {
        const a = -Math.PI / 2 + (k * 2 * Math.PI) / n
        const r = n > 6 ? 44 : narrow ? 50 : 64
        return {
          id: i.id,
          title: i.title,
          kind: 'idea',
          x: rx * Math.cos(a),
          y: ry * Math.sin(a),
          r,
          from: centre.id,
          more: i.kids?.length ?? 0,
        }
      }),
    ]
  }
  const out: Spot[] = [{ id: open.id, title: open.title, kind: 'centre', x: 0, y: 0, r: narrow ? 58 : 82, more: 0 }]
  const kids = open.kids ?? []
  const rows = (i: Idea) => Math.max(1, i.kids?.length ?? 0)
  const stack = (group: Idea[], side: 1 | -1, kidX: number, leafX: number, kidW: number, leafW: number, top: number) => {
    let row = 0
    for (const k of group) {
      out.push({
        id: k.id,
        title: k.title,
        kind: 'kid',
        x: kidX * side,
        y: top + (row + rows(k) / 2) * ROW,
        w: kidW,
        from: open.id,
        more: 0,
      })
      k.kids?.forEach((g, i) =>
        out.push({
          id: g.id,
          title: g.title,
          kind: 'leaf',
          x: leafX * side,
          y: top + (row + i + 0.5) * ROW,
          w: leafW,
          from: k.id,
          more: g.kids?.length ?? 0,
        }),
      )
      row += rows(k)
    }
  }
  if (narrow) stack(kids, 1, -78, 88, 150, 150, 84)
  else
    for (const side of [1, -1] as const) {
      const group = kids.filter((_, i) => i % 2 === (side === 1 ? 0 : 1))
      stack(group, side, 235, 445, 170, 170, (-group.reduce((a, k) => a + rows(k), 0) * ROW) / 2)
    }
  return out
}

// The box around every spot, for fitting the map to its stage.
export function mapBox(spots: Spot[]) {
  const half = (s: Spot) => ({ w: s.r ?? (s.w ?? 0) / 2, h: s.r ?? PILL_H / 2 })
  const xs = spots.flatMap(s => [s.x - half(s).w, s.x + half(s).w])
  const ys = spots.flatMap(s => [s.y - half(s).h, s.y + half(s).h])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}
