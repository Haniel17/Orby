'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, X } from 'lucide-react'
import { checkPlannerInput, type PlannerCheck, type PlannerKind } from '@/lib/planner'
import { useOrby } from '@/lib/store'
import type { PlannerEntry } from '@/lib/types'
import { useLinger } from '@/lib/use-linger'

// `start` (HH:MM) comes from tapping an empty hour, so the new entry opens timed at that hour.
export type SheetTarget = { mode: 'new'; date: string; start?: string } | { mode: 'edit'; entry: PlannerEntry }

const KIND_OPTIONS: { value: PlannerKind; label: string }[] = [
  { value: 'task', label: 'Task' },
  { value: 'event', label: 'Event' },
  { value: 'due', label: 'Due date' },
]

// Native dialog as in the expense sheet: focus stays inside, Escape closes, focus returns to the opener.
export function PlannerSheet({ target, onClose }: { target: SheetTarget | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const shown = useLinger(target)
  const targetRef = useRef(target)
  const onCloseRef = useRef(onClose)
  // The block that opened a deleted entry no longer exists, so focus goes back to Add once the dialog has closed.
  const refocusAddRef = useRef(false)

  useEffect(() => {
    targetRef.current = target
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    if (target && !d.open) {
      d.showModal()
      d.querySelector<HTMLInputElement>('input[name="title"]')?.focus()
    }
    if (!target && d.open) d.close()
  }, [target])

  // Escape and the native close both arrive here; closing from state also fires it, so ignore that case.
  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    const onNativeClose = () => {
      if (targetRef.current) onCloseRef.current()
      if (refocusAddRef.current) {
        refocusAddRef.current = false
        document.getElementById('planner-add')?.focus()
      }
    }
    d.addEventListener('close', onNativeClose)
    return () => d.removeEventListener('close', onNativeClose)
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="planner-sheet-title"
      className="sheet m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-lg md:rounded-card"
    >
      {shown && (
        <EntryForm
          key={shown.mode === 'edit' ? shown.entry.id : `new-${shown.date}-${shown.start ?? ''}`}
          target={shown}
          onDone={() => onClose()}
          onDeleted={() => {
            refocusAddRef.current = true
            onClose()
          }}
        />
      )}
    </dialog>
  )
}

// One hour on, capped at 23:59 so a 23:00 tap still ends the same day.
const hourAfter = (hhmm: string) => {
  const h = Number(hhmm.slice(0, 2)) + 1
  return h > 23 ? '23:59' : `${String(h).padStart(2, '0')}${hhmm.slice(2)}`
}

function EntryForm({ target, onDone, onDeleted }: { target: SheetTarget; onDone: () => void; onDeleted: () => void }) {
  const { addPlannerEntry, updatePlannerEntry, removePlannerEntry } = useOrby()
  const formRef = useRef<HTMLFormElement>(null)
  const entry = target.mode === 'edit' ? target.entry : null

  const [title, setTitle] = useState(entry?.title ?? '')
  const [kind, setKind] = useState<PlannerKind>(entry?.kind ?? 'event')
  const [date, setDate] = useState(entry?.date ?? (target.mode === 'new' ? target.date : ''))
  const tapped = target.mode === 'new' ? target.start : undefined
  const [timed, setTimed] = useState(entry ? entry.start !== undefined : tapped !== undefined)
  const [start, setStart] = useState(entry?.start ?? tapped ?? '09:00')
  const [end, setEnd] = useState(entry?.end ?? (tapped ? hourAfter(tapped) : '10:00'))
  const [error, setError] = useState<PlannerCheck | null>(null)
  const [confirming, setConfirming] = useState(false)

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const input = {
      date,
      title,
      kind,
      start: timed ? start : undefined,
      end: timed && end !== '' ? end : undefined,
    }
    const problem = checkPlannerInput(input)
    if (problem) {
      setError(problem)
      formRef.current?.querySelector<HTMLElement>(`[name="${problem.field}"]`)?.focus()
      return
    }
    if (entry) updatePlannerEntry(entry.id, input)
    else addPlannerEntry(input)
    onDone()
  }

  const fieldClass =
    'w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:outline-2 aria-invalid:outline-danger'
  const errorFor = (field: PlannerCheck['field']) =>
    error?.field === field ? (
      <p id={`planner-${field}-error`} className="text-sm text-danger">
        {error.message}
      </p>
    ) : null
  const describe = (field: PlannerCheck['field']) => (error?.field === field ? `planner-${field}-error` : undefined)

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="planner-sheet-title" className="text-xl font-semibold">
          {entry ? 'Edit entry' : 'New entry'}
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onDone}
          className="grid size-11 place-items-center rounded-pill bg-surface-2 text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="planner-title" className="text-sm font-medium">
          Title
        </label>
        <input
          id="planner-title"
          name="title"
          autoComplete="off"
          value={title}
          onChange={e => setTitle(e.target.value)}
          aria-invalid={error?.field === 'title' || undefined}
          aria-describedby={describe('title')}
          className={fieldClass}
        />
        {errorFor('title')}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-medium">Type</legend>
        <div className="flex flex-wrap gap-2">
          {KIND_OPTIONS.map(o => (
            <label
              key={o.value}
              className={`flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill px-4 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${kind === o.value ? 'bg-accent font-semibold text-on-accent ring-2 ring-text ring-inset' : 'bg-surface-2 text-text'}`}
            >
              <input
                type="radio"
                name="kind"
                value={o.value}
                checked={kind === o.value}
                onChange={() => setKind(o.value)}
                className="sr-only"
              />
              {kind === o.value && <Check aria-hidden="true" className="size-4" />}
              {o.label}
            </label>
          ))}
        </div>
        {errorFor('kind')}
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="planner-date" className="text-sm font-medium">
          Date
        </label>
        <input
          id="planner-date"
          name="date"
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          aria-invalid={error?.field === 'date' || undefined}
          aria-describedby={describe('date')}
          className={fieldClass}
        />
        {errorFor('date')}
      </div>

      <div className="flex flex-col gap-3">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
          <input type="checkbox" name="timed" checked={timed} onChange={e => setTimed(e.target.checked)} className="size-5 accent-accent" />
          Set a time (leave off for an all-day item)
        </label>
        {timed && (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="planner-start" className="text-sm font-medium">
                Starts
              </label>
              <input
                id="planner-start"
                name="start"
                type="time"
                value={start}
                onChange={e => setStart(e.target.value)}
                aria-invalid={error?.field === 'start' || undefined}
                aria-describedby={describe('start')}
                className={fieldClass}
              />
              {errorFor('start')}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="planner-end" className="text-sm font-medium">
                Ends (optional)
              </label>
              <input
                id="planner-end"
                name="end"
                type="time"
                value={end}
                onChange={e => setEnd(e.target.value)}
                aria-invalid={error?.field === 'end' || undefined}
                aria-describedby={describe('end')}
                className={fieldClass}
              />
              {errorFor('end')}
            </div>
          </div>
        )}
      </div>

      {confirming && entry ? (
        <div role="group" aria-label="Confirm delete" className="flex flex-col gap-3 rounded-card bg-surface-2 p-4">
          <p className="text-sm text-text">Delete “{entry.title}”? This cannot be undone.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                removePlannerEntry(entry.id)
                onDeleted()
              }}
              className="min-h-11 rounded-pill bg-danger px-5 text-sm font-semibold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded-pill bg-surface px-5 text-sm font-semibold text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Keep entry
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {entry ? (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="min-h-11 rounded-pill px-4 text-sm font-semibold text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Delete entry
            </button>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="min-h-11 rounded-pill bg-accent px-6 text-sm font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {entry ? 'Save changes' : 'Save entry'}
          </button>
        </div>
      )}
    </form>
  )
}
