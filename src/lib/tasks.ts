import { isIsoDate, isTime } from './schedule'
import type { Task } from './types'

export const TASK_TITLE_MAX = 120

export interface TaskInput {
  title: string
  due?: string // YYYY-MM-DD
  remindAt?: string // YYYY-MM-DDTHH:MM, local wall-clock time
}

export interface TaskCheck {
  field: 'title' | 'due' | 'remindAt'
  message: string
}

// A local date and minute, as <input type="datetime-local"> gives it.
export function isLocalDateTime(x: unknown): x is string {
  if (typeof x !== 'string' || x.length !== 16 || x[10] !== 'T') return false
  return isIsoDate(x.slice(0, 10)) && isTime(x.slice(11))
}

// Null when the task can be saved; otherwise the first problem and its field.
export function checkTaskInput(i: TaskInput): TaskCheck | null {
  const title = i.title.trim()
  if (title === '') return { field: 'title', message: 'Write the task first.' }
  if (title.length > TASK_TITLE_MAX) return { field: 'title', message: `Keep it to ${TASK_TITLE_MAX} characters.` }
  if (i.due !== undefined && !isIsoDate(i.due)) return { field: 'due', message: 'Pick a real date.' }
  if (i.remindAt !== undefined && !isLocalDateTime(i.remindAt)) return { field: 'remindAt', message: 'Pick a date and time.' }
  return null
}

export function toTask(id: string, i: TaskInput, today: string): Task {
  const t: Task = { id, title: i.title.trim(), done: false, createdAt: today }
  if (i.due !== undefined) t.due = i.due
  if (i.remindAt !== undefined) t.remindAt = i.remindAt
  return t
}

export function isTask(x: unknown): x is Task {
  if (typeof x !== 'object' || x === null) return false
  const t = x as Record<string, unknown>
  return (
    typeof t.id === 'string' &&
    typeof t.title === 'string' &&
    typeof t.done === 'boolean' &&
    isIsoDate(t.createdAt) &&
    (t.doneOn === undefined || isIsoDate(t.doneOn)) &&
    (t.due === undefined || isIsoDate(t.due)) &&
    (t.remindAt === undefined || isLocalDateTime(t.remindAt))
  )
}

// The local wall-clock minute, comparable as a string with remindAt.
export function localNow(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

// 'due' once an open task's reminder time has passed. Delivery (email) comes with the backend; this drives the in-app label.
export function reminderStatus(t: Task, now: string): 'none' | 'set' | 'due' {
  if (t.done || t.remindAt === undefined) return 'none'
  return t.remindAt <= now ? 'due' : 'set'
}

// Open before done; then by due date, undated after dated; then newest first.
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1
    if (a.due !== b.due) {
      if (a.due === undefined) return 1
      if (b.due === undefined) return -1
      return a.due < b.due ? -1 : 1
    }
    return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0
  })
}

// The week's progress for the hero tiles: tasks due Monday to Sunday of `today`'s week (YYYY-MM-DD), or every task
// when none is due that week, so a list without dates still shows how far along it is.
export function weekProgress(tasks: Task[], today: string): { label: string; done: number; total: number } {
  const d = new Date(`${today}T00:00:00Z`)
  const mon = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10)
  const sun = new Date(Date.parse(`${mon}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10)
  const week = tasks.filter(t => t.due !== undefined && t.due >= mon && t.due <= sun)
  const shown = week.length > 0 ? week : tasks
  return { label: week.length > 0 ? 'This week' : 'All tasks', done: shown.filter(t => t.done).length, total: shown.length }
}
