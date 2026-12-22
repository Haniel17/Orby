import { budgetLines } from './goals'
import { EMPTY_ORBIT, MOVE_GOAL, PAGES_GOAL, WATER_GOAL } from './orbit'
import type { OrbyState } from './sample-data'
import type { Goal, Task } from './types'

// The leaderboard's rules. Points come from using Orby, never from how much money anyone has, and are counted on the
// server (points-db.ts) from what was saved. Only things done today count, each kind has a daily cap, and every award
// has a key that can be earned once, so ticking a task off and on again pays nothing.

export type PointKind = 'open' | 'money' | 'task' | 'habit' | 'care' | 'weigh' | 'trail' | 'goal' | 'budget' | 'streak'
export interface Award {
  key: string
  kind: PointKind
  points: number
}

export const POINTS = { open: 5, money: 10, task: 5, habit: 5, care: 5, weigh: 10, trail: 15, goal: 50, budget: 50 } as const
// The most of each kind that pays in a day; the others can only be earned once a day anyway.
export const CAPS = { task: 10, habit: 6, care: 7, goal: 1 } as const
// Days in a row, and the bonus each one brings.
export const STREAKS: Record<number, number> = { 3: 10, 7: 30, 14: 50, 30: 100, 60: 200, 100: 300, 365: 1000 }

export const WAYS: { kind: Exclude<PointKind, 'streak'>; label: string; detail: string; href: string }[] = [
  { kind: 'open', label: 'Open Orby', detail: 'Once a day', href: '/home' },
  { kind: 'money', label: 'Log today’s money', detail: 'Any expense or income dated today', href: '/finance?add=expense' },
  { kind: 'task', label: 'Finish something', detail: `Tasks, plans and your Top 3, up to ${CAPS.task} a day`, href: '/tasks' },
  { kind: 'habit', label: 'Keep a habit', detail: `Up to ${CAPS.habit} a day`, href: '/orbit' },
  { kind: 'care', label: 'Look after yourself', detail: 'Water, sleep, movement, reading, check-in, one line, breathing', href: '/orbit' },
  { kind: 'weigh', label: 'Log your weight', detail: 'Once a day', href: '/fitness' },
  { kind: 'trail', label: 'Solve today’s Trail', detail: 'The daily puzzle', href: '/play' },
  { kind: 'goal', label: 'Reach a savings goal', detail: 'One a day at most', href: '/finance/goals' },
  { kind: 'budget', label: 'Stay in budget', detail: 'A full month under every limit you set', href: '/finance/budgets' },
]

const lastMonthEnd = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, 0)).toISOString().slice(0, 10)
const BUDGET_MIN_TXNS = 5 // a month with hardly anything logged proves nothing

// What saving `next` over `prev` earns on `day` (YYYY-MM-DD).
export function earned(prev: { tasks: Task[]; goals: Goal[] }, next: OrbyState, day: string): Award[] {
  const out: Award[] = [{ key: `open:${day}`, kind: 'open', points: POINTS.open }]
  const txns = next.txns.filter(t => !t.reversed)
  if (txns.some(t => t.date === day)) out.push({ key: `money:${day}`, kind: 'money', points: POINTS.money })
  if (next.weights?.some(w => w.date === day)) out.push({ key: `weigh:${day}`, kind: 'weigh', points: POINTS.weigh })

  const before = new Map(prev.tasks.map(t => [t.id, t.done]))
  const log = (next.orbit ?? EMPTY_ORBIT).days[day] ?? {}
  const pay = (kind: 'task' | 'habit' | 'care', keys: string[]) =>
    keys.slice(0, CAPS[kind]).forEach(key => out.push({ key, kind, points: POINTS[kind] }))
  pay('task', [
    ...next.tasks
      .filter(t => t.done && (t.doneOn === day || before.get(t.id) === false || (!before.has(t.id) && t.createdAt === day)))
      .map(t => `task:${t.id}`),
    ...next.planner.filter(p => p.done && p.date === day).map(p => `plan:${p.id}`),
    ...(log.top ?? []).flatMap((t, i) => (t.done && t.text ? [`top:${day}:${i}`] : [])),
  ])
  pay(
    'habit',
    (next.orbit?.habits ?? []).filter(h => log.habits?.includes(h.id)).map(h => `habit:${day}:${h.id}`),
  )
  const care = {
    water: (log.water ?? 0) >= WATER_GOAL,
    sleep: (log.sleep ?? 0) > 0,
    move: (log.move ?? 0) >= MOVE_GOAL,
    read: (log.pages ?? 0) >= PAGES_GOAL,
    check: Boolean(log.mood && log.energy),
    line: Boolean(log.line?.trim()),
    breathe: (log.breathe ?? 0) > 0,
  }
  pay(
    'care',
    Object.entries(care).flatMap(([k, done]) => (done ? [`care:${day}:${k}`] : [])),
  )

  const short = new Set(prev.goals.filter(g => g.saved < g.target).map(g => g.id))
  const reached = next.goals.find(g => g.saved >= g.target && short.has(g.id))
  if (reached) out.push({ key: `goal:${reached.id}`, kind: 'goal', points: POINTS.goal })

  const end = lastMonthEnd(day)
  const month = end.slice(0, 7)
  const lines = budgetLines(next.budgets, txns, end)
  const logged = txns.filter(t => t.type === 'expense' && t.date.startsWith(month)).length
  if (lines.length > 0 && logged >= BUDGET_MIN_TXNS && lines.every(l => l.left >= 0))
    out.push({ key: `budget:${month}`, kind: 'budget', points: POINTS.budget })
  return out
}

// Today's points as far as this device can tell, before the server has counted them. A month in budget may have paid earlier.
export const pointsToday = (state: OrbyState, day: string) =>
  earned(state, state, day).reduce((a, x) => a + (x.kind === 'budget' ? 0 : x.points), 0)

const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

// Days in a row up to today (or yesterday, while today is still open), and the longest run ever.
export function streaks(days: string[], today: string): { current: number; best: number } {
  const set = new Set(days)
  const run = (from: string) => {
    let n = 0
    for (let d = from; set.has(d); d = dayBefore(d)) n++
    return n
  }
  return { current: run(set.has(today) ? today : dayBefore(today)), best: Math.max(0, ...days.map(run)) }
}

// Monday of that day's week: the weekly board starts again then.
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10)
}

// Each level takes 100 points more than the last: 0, 100, 300, 600, 1000…
const TITLES = ['Rookie', 'Regular', 'Steady', 'Focused', 'Sharp', 'Pro', 'Ace', 'Elite', 'Master', 'Legend']
const floorOf = (level: number) => 50 * level * (level - 1)
export function levelOf(points: number) {
  let level = 1
  while (points >= floorOf(level + 1)) level++
  return { level, title: TITLES[Math.min(level, TITLES.length) - 1], from: floorOf(level), to: floorOf(level + 1) }
}

export interface Badge {
  id: string
  label: string
  detail: string
  have: number
  need: number
}
export function badges(count: Partial<Record<PointKind, number>>, bestStreak: number): Badge[] {
  const b = (id: string, label: string, detail: string, have: number | undefined, need: number): Badge => ({
    id,
    label,
    detail,
    have: Math.min(have ?? 0, need),
    need,
  })
  return [
    b('week', 'On a roll', '7 days in a row', bestStreak, 7),
    b('month', 'Unstoppable', '30 days in a row', bestStreak, 30),
    b('money', 'Money minded', 'Money logged on 30 days', count.money, 30),
    b('task', 'Task machine', '50 tasks finished', count.task, 50),
    b('habit', 'Green thumb', '50 habits kept', count.habit, 50),
    b('care', 'Well kept', '50 good things for yourself', count.care, 50),
    b('weigh', 'Scale regular', '20 weigh-ins', count.weigh, 20),
    b('trail', 'Trailblazer', '10 Trails solved', count.trail, 10),
    b('goal', 'Goal getter', 'A savings goal reached', count.goal, 1),
    b('budget', 'Budget boss', '3 months in budget', count.budget, 3),
  ]
}

export const BOARD_NAME_MAX = 24
// Shown to everyone: letters and digits of any script, spaces and a little punctuation, with at least two letters.
export function boardName(text: unknown): string | null {
  if (typeof text !== 'string') return null
  const name = text.normalize('NFC').trim().replace(/\s+/g, ' ')
  const ok = name.length <= BOARD_NAME_MAX && /^[\p{L}\p{M}\p{N} ._'’-]+$/u.test(name) && (name.match(/\p{L}/gu)?.length ?? 0) >= 2
  return ok ? name : null
}
