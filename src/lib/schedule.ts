import type { SchedulePattern } from './types'

export interface Shift {
  date: string // YYYY-MM-DD, the day the shift starts
  start: string // HH:MM
  end: string // HH:MM; earlier than start for an overnight shift
}

const DAY_MS = 86_400_000
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

export const isTime = (x: unknown): x is string => typeof x === 'string' && TIME.test(x)

// A real calendar date, so 2026-02-30 is refused rather than rolled over.
export function isIsoDate(x: unknown): x is string {
  if (typeof x !== 'string' || !DATE.test(x)) return false
  const ms = Date.parse(`${x}T00:00:00Z`)
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === x
}

const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

// Every shift that starts between `from` and `to` (both UTC midnight, both inclusive), except on holidays (YYYY-MM-DD).
export function shiftsBetween(p: SchedulePattern, from: Date, to: Date, holidays: string[] = []): Shift[] {
  const off = new Set(holidays)
  return patternShifts(p, from, to).filter(s => !off.has(s.date))
}

function patternShifts(p: SchedulePattern, from: Date, to: Date): Shift[] {
  const out: Shift[] = []
  const last = utcDay(to)
  if (p.kind === 'weekly') {
    const days = new Set(p.days)
    for (let t = utcDay(from); t <= last; t += DAY_MS) {
      if (days.has(new Date(t).getUTCDay())) out.push({ date: new Date(t).toISOString().slice(0, 10), start: p.start, end: p.end })
    }
    return out
  }
  const cycle = p.on + p.off
  if (p.on <= 0 || cycle <= 0) return out
  const anchor = Date.parse(`${p.anchor}T00:00:00Z`)
  for (let t = utcDay(from); t <= last; t += DAY_MS) {
    const offset = Math.round((t - anchor) / DAY_MS)
    const phase = ((offset % cycle) + cycle) % cycle
    if (phase < p.on) out.push({ date: new Date(t).toISOString().slice(0, 10), start: p.start, end: p.end })
  }
  return out
}

// Null when the pattern is usable; otherwise the message the editor shows.
export function scheduleError(p: SchedulePattern): string | null {
  if (!isTime(p.start) || !isTime(p.end)) return 'Use times like 09:00.'
  if (p.start === p.end) return 'A shift cannot start and end at the same time.'
  if (p.kind === 'weekly') {
    if (p.days.length === 0) return 'Choose at least one working day.'
    if (!p.days.every(d => Number.isInteger(d) && d >= 0 && d <= 6)) return 'Choose days of the week only.'
    return null
  }
  const count = (n: number) => Number.isInteger(n) && n >= 1 && n <= 60
  if (!count(p.on) || !count(p.off)) return 'Use whole numbers from 1 to 60 for days on and days off.'
  if (!isIsoDate(p.anchor)) return 'Pick the first day of a shift.'
  return null
}
