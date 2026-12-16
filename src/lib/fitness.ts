import { addDays, isoOf } from './planner'

// One weigh-in a day, in kilograms to one decimal.
export interface Weigh {
  date: string // YYYY-MM-DD
  kg: number
}

export const KG_MIN = 20
export const KG_MAX = 400

// A weight a person could type: within range and to one decimal at most.
export const validKg = (kg: number) => Number.isFinite(kg) && kg >= KG_MIN && kg <= KG_MAX && Math.abs(kg * 10 - Math.round(kg * 10)) < 1e-6

export const roundKg = (kg: number) => Math.round(kg * 10) / 10

// Pure. Logging a day again replaces that day's weight; the list stays in date order.
export function logWeight(list: Weigh[], date: string, kg: number): Weigh[] {
  return [...list.filter(w => w.date !== date), { date, kg: roundKg(kg) }].sort((a, b) => (a.date < b.date ? -1 : 1))
}

const back = (todayIso: string, days: number) => isoOf(addDays(new Date(`${todayIso}T00:00:00Z`), -days))

// Weigh-ins from `days` ago up to today; null keeps them all.
export const weighsSince = (list: Weigh[], todayIso: string, days: number | null) =>
  days === null ? list : list.filter(w => w.date >= back(todayIso, days) && w.date <= todayIso)

// The latest weight less the last one logged on or before `days` ago, or the first one if none is that old.
// Undefined with fewer than two weigh-ins.
export function changeOver(list: Weigh[], todayIso: string, days: number): number | undefined {
  if (list.length < 2) return undefined
  const from = back(todayIso, days)
  const then = list.findLast(w => w.date <= from) ?? list[0]
  const latest = list[list.length - 1]
  return then === latest ? undefined : roundKg(latest.kg - then.kg)
}

// Days in a row with a weigh-in, ending today, or yesterday when today is not logged yet.
export function streak(list: Weigh[], todayIso: string): number {
  const days = new Set(list.map(w => w.date))
  let at = days.has(todayIso) ? todayIso : back(todayIso, 1)
  let n = 0
  while (days.has(at)) {
    n++
    at = back(at, 1)
  }
  return n
}

// How far from the first weigh-in toward the goal, 0 to 1. Undefined without a goal or when it was met from the start.
export function goalProgress(list: Weigh[], goal: number | undefined): number | undefined {
  if (goal === undefined || list.length === 0) return undefined
  const start = list[0].kg
  const latest = list[list.length - 1].kg
  if (start === goal) return undefined
  return Math.min(1, Math.max(0, (start - latest) / (start - goal)))
}
