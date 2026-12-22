'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { focusRing } from '@/components/plans-screens'
import { localToday } from '@/lib/money'
import { addDays, isoOf } from '@/lib/planner'
import { moduleOn } from '@/lib/sample-data'
import { readLine, type Said } from '@/lib/say'
import { useOrby } from '@/lib/store'

const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
export const dayName = (iso: string) => {
  const today = localToday()
  return iso === isoOf(today) ? 'Today' : iso === isoOf(addDays(today, 1)) ? 'Tomorrow' : dayFmt.format(new Date(`${iso}T00:00:00Z`))
}
export const whenText = (s: Said) =>
  [
    s.dates.length > 1 ? `${s.dates.length} days from ${dayName(s.dates[0]).replace(/^To/, 'to')}` : dayName(s.dates[0]),
    s.start && (s.end ? `${s.start}–${s.end}` : s.start),
  ]
    .filter(Boolean)
    .join(', ')

export interface Filed {
  title: string
  where: string
}

// Puts lines where they belong: anything with a day or time goes in the planner, the rest on the task list. With one
// of the two switched off in Settings, the other takes everything. `day` sends every line to that day's plan.
export function useFiler() {
  const { state, addPlannerEntry, addTask, removePlannerEntry, removeTask } = useOrby()
  const planner = moduleOn(state.modules, 'planner')
  const tasks = moduleOn(state.modules, 'tasks')
  const file = (lines: string[], day?: Date): { filed: Filed[]; undo(): void } => {
    const today = localToday()
    const undos: (() => void)[] = []
    const filed = lines.map((line): Filed => {
      const said = readLine(line, today, day)
      if (said.dates.length === 0 && (day || !tasks)) said.dates.push(isoOf(day ?? today))
      if (planner && said.dates.length > 0) {
        for (const date of said.dates) {
          const id = addPlannerEntry({ date, title: said.title, kind: said.start ? 'event' : 'task', start: said.start, end: said.end })
          undos.push(() => removePlannerEntry(id))
        }
        return { title: said.title, where: whenText(said) }
      }
      const id = addTask({ title: said.title, due: said.dates[0] })
      undos.push(() => removeTask(id))
      return { title: said.title, where: said.dates[0] ? dayName(said.dates[0]) : 'The list' }
    })
    return { filed, undo: () => undos.forEach(u => u()) }
  }
  return { on: planner || tasks, file }
}

// One line, typed the way it would be said, with what Orby understood shown as you type.
export function SayBox({ day, label, notify }: { day: Date; label: string; notify(text: string, undo?: () => void): void }) {
  const [text, setText] = useState('')
  const { file } = useFiler()
  const said = text.trim() ? readLine(text, localToday(), day) : null
  if (said?.dates.length === 0) said.dates.push(isoOf(day))
  return (
    <form
      onSubmit={e => {
        e.preventDefault()
        if (!text.trim()) return
        const { filed, undo } = file([text], day)
        notify(`${filed[0].title} · ${filed[0].where}`, undo)
        setText('')
      }}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <div
        className={`flex items-center gap-2 rounded-pill bg-surface-2 p-1.5 pl-4 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-accent`}
      >
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          maxLength={160}
          aria-label={label}
          placeholder="Lunch with Sam 1pm"
          className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
        />
        <button
          type="submit"
          aria-label="Add"
          className={`grid size-9 shrink-0 place-items-center rounded-full bg-text text-bg transition-transform active:scale-90 ${focusRing}`}
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
      </div>
      <p aria-live="polite" className="min-h-5 truncate px-4 text-xs text-muted">
        {said && (
          <span key={whenText(said)} className="balance-swap">
            <span translate="no">{said.title}</span> · {whenText(said)}
          </span>
        )}
      </p>
    </form>
  )
}
