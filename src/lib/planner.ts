import { dayOf } from './money'
import { isIsoDate, isTime, shiftsBetween } from './schedule'
import { moduleOn, type OrbyState } from './sample-data'
import type { PlannerEntry } from './types'

export type PlannerKind = PlannerEntry['kind']
export const ENTRY_KINDS: PlannerKind[] = ['task', 'event', 'due']
export const TITLE_MAX = 120

export interface PlannerInput {
  date: string
  title: string
  kind: PlannerKind
  start?: string
  end?: string
}

export interface PlannerCheck {
  field: 'title' | 'date' | 'kind' | 'start' | 'end'
  message: string
}

// Null when the entry can be saved; otherwise the first problem, with the field it belongs to.
export function checkPlannerInput(i: PlannerInput): PlannerCheck | null {
  const title = i.title.trim()
  if (title === '') return { field: 'title', message: 'Add a title.' }
  if (title.length > TITLE_MAX) return { field: 'title', message: `Keep the title to ${TITLE_MAX} characters.` }
  if (!isIsoDate(i.date)) return { field: 'date', message: 'Pick a date.' }
  if (!ENTRY_KINDS.includes(i.kind)) return { field: 'kind', message: 'Choose a type.' }
  if (i.start !== undefined && !isTime(i.start)) return { field: 'start', message: 'Use a start time like 09:00.' }
  if (i.end !== undefined) {
    if (i.start === undefined) return { field: 'end', message: 'Add a start time before an end time.' }
    if (!isTime(i.end)) return { field: 'end', message: 'Use an end time like 10:30.' }
    if (i.end <= i.start) return { field: 'end', message: 'The end must be after the start.' }
  }
  return null
}

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const DAY_MIN = 24 * 60

export interface Lane {
  lane: number // 0-based column
  lanes: number // columns in the overlapping cluster this item belongs to
  cluster: number // index of the overlapping cluster, in time order
}

// Greedy columns: overlapping items sit side by side; an item that touches another (ends when it starts) does not overlap it.
export function layoutDay(items: { id: string; start: number; end: number }[]): Map<string, Lane> {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end)
  const out = new Map<string, Lane>()
  let cluster: string[] = []
  let clusterEnd = -1
  let laneEnds: number[] = []
  let clusterIndex = -1
  const close = () => {
    for (const id of cluster) out.set(id, { ...(out.get(id) as Lane), lanes: laneEnds.length })
    cluster = []
    laneEnds = []
  }
  for (const it of sorted) {
    if (cluster.length > 0 && it.start >= clusterEnd) close()
    if (cluster.length === 0) clusterIndex++
    let lane = laneEnds.findIndex(e => e <= it.start)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(it.end)
    } else {
      laneEnds[lane] = it.end
    }
    out.set(it.id, { lane, lanes: 0, cluster: clusterIndex })
    cluster.push(it.id)
    clusterEnd = Math.max(clusterEnd, it.end)
  }
  close()
  return out
}

// Minutes from midnight for a timed item. An end at or before the start means it runs past midnight.
export function minuteSpan(item: { start: string; end?: string }): { start: number; end: number } {
  const start = toMinutes(item.start)
  if (item.end === undefined) return { start, end: Math.min(start + 60, DAY_MIN) }
  const end = toMinutes(item.end)
  return { start, end: end > start ? end : DAY_MIN }
}

export const addDays = (d: Date, n: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n))
export const isoOf = (d: Date) => d.toISOString().slice(0, 10)
export const mondayOf = (d: Date) => addDays(d, -((d.getUTCDay() + 6) % 7))

// Weeks of a calendar month, Monday first. Null marks days outside the month.
export function monthWeeks(anyDay: Date): (Date | null)[][] {
  const y = anyDay.getUTCFullYear()
  const m = anyDay.getUTCMonth()
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7
  const cells: (Date | null)[] = [...Array<null>(lead).fill(null)]
  for (let d = 1; d <= last; d++) cells.push(new Date(Date.UTC(y, m, d)))
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (Date | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export interface PlanItem {
  key: string
  kind: PlannerKind | 'shift'
  title: string
  start?: string // HH:MM
  end?: string // HH:MM
  entryId?: string // set for entries the user can edit
  done?: boolean
}

// Everything on one day: the user's entries, the work shift (and the tail of last night's shift), and read-only dues.
export function itemsOn(state: OrbyState, date: Date): PlanItem[] {
  const iso = isoOf(date)
  const items: PlanItem[] = state.planner
    .filter(e => e.date === iso)
    .map(e => ({ key: e.id, kind: e.kind, title: e.title, start: e.start, end: e.end, entryId: e.id, done: e.done }))

  // Someone who doesn't work switches shifts off; the pattern is kept for later.
  // A holiday has no shift of its own; a night shift from the day before still runs into it.
  if (moduleOn(state.modules, 'work') && state.holidays?.includes(iso))
    items.push({ key: `holiday-${iso}`, kind: 'shift', title: 'Holiday, no work shift' })
  for (const s of moduleOn(state.modules, 'work') ? shiftsBetween(state.schedule, addDays(date, -1), date, state.holidays) : []) {
    if (s.date === iso) items.push({ key: `shift-${iso}`, kind: 'shift', title: 'Work shift', start: s.start, end: s.end })
    else if (s.end < s.start)
      items.push({ key: `shift-${s.date}-tail`, kind: 'shift', title: 'Work shift, continued', start: '00:00', end: s.end })
  }

  const t = date.getTime()
  const y = date.getUTCFullYear()
  const m = date.getUTCMonth()
  for (const c of state.commitments) {
    if (dayOf(y, m, c.dueDay) === t) items.push({ key: `due-${c.id}`, kind: 'due', title: `${c.name} due` })
  }
  // Debt dues follow the debts module, like every other place they are counted.
  for (const d of state.modules.debts ? state.debts : []) {
    if (dayOf(y, m, d.dueDay) === t) items.push({ key: `due-${d.id}`, kind: 'due', title: `${d.name} due` })
  }

  // Untimed first (empty key sorts before any HH:MM), then by start time and title.
  return items.sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '') || a.title.localeCompare(b.title))
}

export type Span = { item: PlanItem; start: number; end: number }

// Groups timed items into overlap clusters. Clusters wider than maxLanes go to `over`, the rest to `fit`.
export function splitClusters(items: PlanItem[], maxLanes: number) {
  const spans: Span[] = items.map(item => ({ item, ...minuteSpan({ start: item.start ?? '00:00', end: item.end }) }))
  const lanes = layoutDay(spans.map(s => ({ id: s.item.key, start: s.start, end: s.end })))
  const clusters = new Map<number, Span[]>()
  for (const s of spans) {
    const c = lanes.get(s.item.key)?.cluster ?? 0
    clusters.set(c, [...(clusters.get(c) ?? []), s])
  }
  const fit: Span[] = []
  const over: Span[][] = []
  for (const group of clusters.values()) {
    if ((lanes.get(group[0].item.key)?.lanes ?? 1) > maxLanes) over.push(group)
    else fit.push(...group)
  }
  return { fit, over, lanes }
}
