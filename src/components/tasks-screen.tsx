'use client'

import { useEffect, useId, useState, type FormEvent } from 'react'
import { Bell, BellRing, CalendarDays, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { localToday } from '@/lib/money'
import { useOrby } from '@/lib/store'
import { HeroTile } from '@/components/tiles'
import {
  checkTaskInput,
  localNow,
  reminderStatus,
  sortTasks,
  TASK_TITLE_MAX,
  weekProgress,
  type TaskCheck,
  type TaskInput,
} from '@/lib/tasks'
import type { Task } from '@/lib/types'

type Filter = 'open' | 'done' | 'all'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'open', label: 'To do' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
]

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing} aria-invalid:outline-2 aria-invalid:outline-danger`
const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const DAY_MS = 86_400_000

const isoToday = () => localToday().toISOString().slice(0, 10)

function dayLabel(iso: string, today: string): string {
  const diff = Math.round((Date.parse(iso) - Date.parse(today)) / DAY_MS)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return dayFmt.format(new Date(`${iso}T00:00:00Z`))
}

function reminderLabel(remindAt: string, today: string): string {
  return `${dayLabel(remindAt.slice(0, 10), today)}, ${remindAt.slice(11)}`
}

// Re-renders every 30 seconds so a reminder turns due without a reload.
function useNow(): string {
  const [now, setNow] = useState(() => localNow())
  useEffect(() => {
    const t = setInterval(() => setNow(localNow()), 30_000)
    return () => clearInterval(t)
  }, [])
  return now
}

export function TasksScreen() {
  const { state } = useOrby()
  const [filter, setFilter] = useState<Filter>('open')
  const now = useNow()
  const today = isoToday()
  const open = state.tasks.filter(t => !t.done).length
  const done = state.tasks.length - open
  const week = weekProgress(state.tasks, today)
  const dueReminders = state.tasks.filter(t => reminderStatus(t, now) === 'due')
  const shown = sortTasks(state.tasks).filter(t => (filter === 'all' ? true : filter === 'done' ? t.done : !t.done))

  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Tasks</h1>
        <p className="mt-1 text-sm text-muted">
          {open} to do · {done} done
        </p>
      </header>

      {/* One column on phones; from 1024px the week and the composer sit left (sticky) and the list right, as Wishlist. */}
      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6 lg:sticky lg:top-6">
          <HeroTile
            label={week.label}
            done={week.done}
            total={week.total}
            unit="tasks done"
            href="/planner"
            action={week.total === 0 ? 'Plan your week' : 'Plan it'}
          />

          {dueReminders.length > 0 && (
            <div role="status" className="flex items-start gap-3 rounded-card bg-pastel-3 px-4 py-3 text-on-pastel">
              <BellRing aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              <p className="text-sm font-medium">
                {dueReminders.length === 1 ? `Reminder: ${dueReminders[0].title}` : `${dueReminders.length} reminders are due.`}
              </p>
            </div>
          )}

          <Composer />
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <div role="group" aria-label="Show" className="flex gap-2">
            {FILTERS.map(f => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={`h-10 rounded-pill px-4 text-sm font-medium transition-colors ${focusRing} ${
                  filter === f.value ? 'bg-accent text-on-accent' : 'bg-surface text-text hover:bg-surface-2'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <section aria-label="Task list" className="rounded-card bg-surface px-2 py-1">
            {shown.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-muted">
                {filter === 'done'
                  ? 'Nothing finished yet.'
                  : filter === 'open'
                    ? 'All clear. Nothing left to do.'
                    : 'No tasks yet. Write your first one.'}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {shown.map(t => (
                  <TaskRow key={t.id} task={t} now={now} today={today} />
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

// Write a task; a date and a reminder are optional and open on demand.
function Composer() {
  const { addTask } = useOrby()
  const [title, setTitle] = useState('')
  const [extras, setExtras] = useState(false)
  const [due, setDue] = useState('')
  const [remindAt, setRemindAt] = useState('')
  const [error, setError] = useState<TaskCheck | null>(null)
  const id = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input: TaskInput = { title, due: due || undefined, remindAt: remindAt || undefined }
    const problem = checkTaskInput(input)
    setError(problem)
    if (problem) return
    addTask(input)
    setTitle('')
    setDue('')
    setRemindAt('')
    setExtras(false)
  }

  const chipClass = `inline-flex h-9 items-center gap-1.5 rounded-pill bg-surface-2 px-3 text-xs font-medium text-text ${focusRing}`

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-3 rounded-card bg-surface p-3">
      <div className="flex items-center gap-2">
        <label htmlFor={`${id}-title`} className="sr-only">
          New task
        </label>
        <input
          id={`${id}-title`}
          value={title}
          onChange={e => setTitle(e.target.value)}
          maxLength={TASK_TITLE_MAX}
          placeholder="Write a task…"
          autoComplete="off"
          aria-invalid={error?.field === 'title' || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${fieldClass} min-w-0 flex-1`}
        />
        <button
          type="submit"
          aria-label="Add task"
          className={`grid size-12 shrink-0 place-items-center rounded-pill bg-accent text-on-accent transition-opacity active:opacity-80 ${focusRing}`}
        >
          <Plus aria-hidden="true" className="size-5" />
        </button>
      </div>

      {extras ? (
        <div className="grid grid-cols-1 gap-3 px-1 pb-1 min-[420px]:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted">
            Due date
            <input
              type="date"
              value={due}
              onChange={e => setDue(e.target.value)}
              aria-invalid={error?.field === 'due' || undefined}
              className={fieldClass}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted">
            Remind me at
            <input
              type="datetime-local"
              value={remindAt}
              onChange={e => setRemindAt(e.target.value)}
              aria-invalid={error?.field === 'remindAt' || undefined}
              className={fieldClass}
            />
          </label>
        </div>
      ) : (
        <div className="flex gap-2 px-1 pb-1">
          <button type="button" onClick={() => setExtras(true)} className={chipClass}>
            <CalendarDays aria-hidden="true" className="size-4" />
            Add date
          </button>
          <button type="button" onClick={() => setExtras(true)} className={chipClass}>
            <Bell aria-hidden="true" className="size-4" />
            Add reminder
          </button>
        </div>
      )}
      {error && (
        <p id={`${id}-error`} className="px-1 text-sm text-danger">
          {error.message}
        </p>
      )}
    </form>
  )
}

function TaskRow({ task, now, today }: { task: Task; now: string; today: string }) {
  const { toggleTask } = useOrby()
  const [editing, setEditing] = useState(false)
  const status = reminderStatus(task, now)
  const overdue = !task.done && task.due !== undefined && task.due < today
  const checkId = useId()

  if (editing) return <TaskEditor task={task} onDone={() => setEditing(false)} />

  return (
    <li className="flex min-w-0 items-start gap-3 px-3 py-3.5">
      <input id={checkId} type="checkbox" checked={task.done} onChange={() => toggleTask(task.id)} className="peer sr-only" />
      <label
        htmlFor={checkId}
        className={`mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
          task.done ? 'border-accent bg-accent text-on-accent' : 'border-muted text-transparent hover:border-text'
        }`}
      >
        <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
        <span className="sr-only">Done: {task.title}</span>
      </label>

      <div className="min-w-0 flex-1">
        <p
          translate="no"
          className={`text-[0.9375rem] leading-snug wrap-break-word ${task.done ? 'text-muted line-through' : 'text-text'}`}
        >
          {task.title}
        </p>
        {(task.due !== undefined || task.remindAt !== undefined) && (
          <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
            {task.due !== undefined && (
              <span
                className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 ${
                  overdue ? 'bg-danger/15 font-medium text-danger' : 'bg-surface-2 text-muted'
                }`}
              >
                <CalendarDays aria-hidden="true" className="size-3.5" />
                {overdue ? `Overdue · ${dayLabel(task.due, today)}` : dayLabel(task.due, today)}
              </span>
            )}
            {task.remindAt !== undefined && !task.done && (
              <span
                className={`inline-flex items-center gap-1 rounded-pill px-2 py-0.5 ${
                  status === 'due' ? 'bg-pastel-3 font-medium text-on-pastel' : 'bg-surface-2 text-muted'
                }`}
              >
                {status === 'due' ? <BellRing aria-hidden="true" className="size-3.5" /> : <Bell aria-hidden="true" className="size-3.5" />}
                {status === 'due' ? 'Reminder due' : reminderLabel(task.remindAt, today)}
              </span>
            )}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => setEditing(true)}
        className={`grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-text ${focusRing}`}
      >
        <Pencil aria-hidden="true" className="size-4" />
        <span className="sr-only">Edit {task.title}</span>
      </button>
    </li>
  )
}

function TaskEditor({ task, onDone }: { task: Task; onDone: () => void }) {
  const { updateTask, removeTask } = useOrby()
  const [title, setTitle] = useState(task.title)
  const [due, setDue] = useState(task.due ?? '')
  const [remindAt, setRemindAt] = useState(task.remindAt ?? '')
  const [error, setError] = useState<TaskCheck | null>(null)
  const id = useId()

  const save = (e: FormEvent) => {
    e.preventDefault()
    const input: TaskInput = { title, due: due || undefined, remindAt: remindAt || undefined }
    const problem = checkTaskInput(input)
    setError(problem)
    if (problem) return
    updateTask(task.id, input)
    onDone()
  }

  return (
    <li className="px-1 py-2">
      <form noValidate onSubmit={save} className="flex flex-col gap-3 rounded-2xl bg-bg/40 p-3">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-muted">
          Task
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            maxLength={TASK_TITLE_MAX}
            autoFocus
            aria-invalid={error?.field === 'title' || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            className={fieldClass}
          />
        </label>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted">
            Due date
            <input type="date" value={due} onChange={e => setDue(e.target.value)} className={fieldClass} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-muted">
            Remind me at
            <input type="datetime-local" value={remindAt} onChange={e => setRemindAt(e.target.value)} className={fieldClass} />
          </label>
        </div>
        {error && (
          <p id={`${id}-error`} className="text-sm text-danger">
            {error.message}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className={`inline-flex h-10 items-center rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent ${focusRing}`}
          >
            Save
          </button>
          <button
            type="button"
            onClick={onDone}
            className={`inline-flex h-10 items-center gap-1 rounded-pill bg-surface-2 px-4 text-sm font-medium text-text ${focusRing}`}
          >
            <X aria-hidden="true" className="size-4" />
            Cancel
          </button>
          <button
            type="button"
            onClick={() => removeTask(task.id)}
            className={`ml-auto inline-flex h-10 items-center gap-1.5 rounded-pill px-3 text-sm font-medium text-danger hover:bg-danger/10 ${focusRing}`}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            Delete
            <span className="sr-only"> {task.title}</span>
          </button>
        </div>
      </form>
    </li>
  )
}
