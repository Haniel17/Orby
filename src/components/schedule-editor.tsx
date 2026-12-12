'use client'

import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { addDays, isoOf } from '@/lib/planner'
import { localToday } from '@/lib/money'
import { scheduleError, shiftsBetween } from '@/lib/schedule'
import { useOrby } from '@/lib/store'
import type { SchedulePattern } from '@/lib/types'

// Monday first, as Indian working weeks are usually written; the stored numbers are 0 = Sunday.
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const DAY_NAME: Record<number, string> = { 0: 'Sun', 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' }
const previewFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

// Form state holds text for the number and date fields; patternFrom turns it into a schedule.
interface Draft {
  kind: SchedulePattern['kind']
  days: number[]
  on: string
  off: string
  anchor: string
  start: string
  end: string
}

function draftFrom(s: SchedulePattern): Draft {
  const base = { start: s.start, end: s.end, on: '4', off: '2', anchor: isoOf(localToday()), days: [1, 2, 3, 4, 5] }
  if (s.kind === 'weekly') return { ...base, kind: 'weekly', days: s.days }
  return { ...base, kind: 'rotation', on: String(s.on), off: String(s.off), anchor: s.anchor }
}

function patternFrom(d: Draft): SchedulePattern {
  if (d.kind === 'weekly') return { kind: 'weekly', days: DAY_ORDER.filter(x => d.days.includes(x)), start: d.start, end: d.end }
  return { kind: 'rotation', on: Number(d.on), off: Number(d.off), anchor: d.anchor, start: d.start, end: d.end }
}

export function ScheduleEditor() {
  const { state, setSchedule } = useOrby()
  const [draft, setDraft] = useState<Draft>(() => draftFrom(state.schedule))
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const pattern = patternFrom(draft)
  const problem = scheduleError(pattern)
  const today = localToday()
  const preview = problem ? [] : shiftsBetween(pattern, today, addDays(today, 6))

  function update(patch: Partial<Draft>) {
    setDraft(d => ({ ...d, ...patch }))
    setSaved(false)
    setError(null)
  }

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (problem) {
      setError(problem)
      return
    }
    setSchedule(pattern)
    setSaved(true)
  }

  const fieldClass =
    'w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
  // Selected chips also get a check mark and a ring, so the state does not rely on colour alone.
  const choice = (on: boolean) =>
    `flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill px-4 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${on ? 'bg-accent font-semibold text-on-accent ring-2 ring-text ring-inset' : 'bg-surface-2 text-text'}`

  return (
    <div className="flex flex-col gap-6">
      <form noValidate onSubmit={save} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium">Pattern</legend>
          <div className="flex flex-wrap gap-2">
            <label className={choice(draft.kind === 'weekly')}>
              <input type="radio" name="kind" value="weekly" checked={draft.kind === 'weekly'} onChange={() => update({ kind: 'weekly' })} className="sr-only" />
              {draft.kind === 'weekly' && <Check aria-hidden="true" className="size-4" />}
              Weekly
            </label>
            <label className={choice(draft.kind === 'rotation')}>
              <input type="radio" name="kind" value="rotation" checked={draft.kind === 'rotation'} onChange={() => update({ kind: 'rotation' })} className="sr-only" />
              {draft.kind === 'rotation' && <Check aria-hidden="true" className="size-4" />}
              Rotation
            </label>
          </div>
        </fieldset>

        {draft.kind === 'weekly' ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">Working days</legend>
            <div className="flex flex-wrap gap-2">
              {DAY_ORDER.map(d => {
                const on = draft.days.includes(d)
                return (
                  <label key={d} className={choice(on)}>
                    <input
                      type="checkbox"
                      name="day"
                      value={d}
                      checked={on}
                      onChange={e => update({ days: e.target.checked ? [...draft.days, d] : draft.days.filter(x => x !== d) })}
                      className="sr-only"
                    />
                    {on && <Check aria-hidden="true" className="size-4" />}
                    {DAY_NAME[d]}
                  </label>
                )
              })}
            </div>
          </fieldset>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rot-on" className="text-sm font-medium">
                Days on
              </label>
              <input id="rot-on" name="on" type="number" inputMode="numeric" min={1} max={60} value={draft.on} onChange={e => update({ on: e.target.value })} className={fieldClass} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="rot-off" className="text-sm font-medium">
                Days off
              </label>
              <input id="rot-off" name="off" type="number" inputMode="numeric" min={1} max={60} value={draft.off} onChange={e => update({ off: e.target.value })} className={fieldClass} />
            </div>
            <div className="col-span-2 flex flex-col gap-1.5">
              <label htmlFor="rot-anchor" className="text-sm font-medium">
                A day you work
              </label>
              <input id="rot-anchor" name="anchor" type="date" value={draft.anchor} onChange={e => update({ anchor: e.target.value })} className={fieldClass} />
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="shift-start" className="text-sm font-medium">
              Starts
            </label>
            <input id="shift-start" name="start" type="time" value={draft.start} onChange={e => update({ start: e.target.value })} className={fieldClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="shift-end" className="text-sm font-medium">
              Ends
            </label>
            <input id="shift-end" name="end" type="time" value={draft.end} onChange={e => update({ end: e.target.value })} className={fieldClass} />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="min-h-11 rounded-pill bg-accent px-6 text-sm font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Save schedule
          </button>
          {saved && (
            <p role="status" className="text-sm text-success">
              Schedule saved.
            </p>
          )}
        </div>
      </form>

      <section aria-labelledby="preview-heading" className="rounded-card bg-surface-2 p-4">
        <h3 id="preview-heading" className="text-sm font-semibold text-text">
          Next 7 days
        </h3>
        {problem ? (
          <p className="mt-2 text-sm text-muted">Finish the schedule above to see the next 7 days.</p>
        ) : preview.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No shifts in the next 7 days.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2">
            {preview.map(s => (
              <li key={s.date} className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
                <span className="text-text">{previewFmt.format(new Date(`${s.date}T00:00:00Z`))}</span>
                <span className="tabular-nums text-muted">
                  {s.start}–{s.end}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
