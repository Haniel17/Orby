'use client'

import type { ReactNode } from 'react'
import { Check, Plus, X } from 'lucide-react'
import { focusRing } from '@/components/plans-screens'
import { EMPTY_ORBIT, logDay, TEXT_MAX, type DayLog, type Orbit } from '@/lib/orbit'
import { isoOf } from '@/lib/planner'
import { useOrby } from '@/lib/store'

export type Notify = (text: string, undo?: () => void) => void

export interface Day {
  o: Orbit
  d: DayLog
  today: Date
  iso: string
  change(f: (o: Orbit) => Orbit): void
  log(patch: (d: DayLog) => DayLog): void
  notify: Notify
}

export function useDay(today: Date, notify: Notify): Day {
  const { state, changeOrbit } = useOrby()
  const o = state.orbit ?? EMPTY_ORBIT
  const iso = isoOf(today)
  return { o, d: o.days[iso] ?? {}, today, iso, change: changeOrbit, log: p => changeOrbit(x => logDay(x, iso, p)), notify }
}

export function Round({
  label,
  onClick,
  strong = false,
  children,
}: {
  label: string
  onClick(): void
  strong?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`grid place-items-center rounded-full font-semibold transition-transform active:scale-90 ${
        strong ? 'glow size-14 bg-text text-bg' : 'size-11 bg-current/10'
      } ${focusRing}`}
    >
      {children}
    </button>
  )
}

export function Tile({
  id,
  title,
  sub,
  tone = 'bg-surface text-text',
  children,
}: {
  id: string
  title: string
  sub?: ReactNode
  tone?: string
  children: ReactNode
}) {
  return (
    <section id={`orbit-${id}`} aria-labelledby={`orbit-${id}-title`} className={`relative min-w-0 scroll-mt-6 rounded-card p-5 ${tone}`}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id={`orbit-${id}-title`} className="text-lg font-semibold">
          {title}
        </h2>
        {sub !== undefined && <p className="shrink-0 text-sm opacity-75">{sub}</p>}
      </div>
      {children}
    </section>
  )
}

// A round tick that pops as it fills.
export function Tick({ on, label, onToggle, pastel }: { on: boolean; label: string; onToggle(): void; pastel?: boolean }) {
  const [filled, empty] = pastel
    ? ['border-on-pastel bg-on-pastel text-pastel-3', 'border-on-pastel/60 hover:border-on-pastel']
    : ['border-text bg-text text-bg', 'border-muted hover:border-text']
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className={`-m-2.5 grid size-11 shrink-0 place-items-center rounded-full ${focusRing}`}
    >
      <span
        key={String(on)}
        className={`grid size-6 place-items-center rounded-full border-2 transition-colors ${on ? `lit ${filled}` : empty}`}
      >
        {on && <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />}
      </span>
    </button>
  )
}

export function RemoveButton({ label, onClick }: { label: string; onClick(): void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:text-text ${focusRing}`}
    >
      <X aria-hidden="true" className="size-4" />
    </button>
  )
}

// Text that saves when you leave it or press Enter, so typing never writes on every letter.
export function Field({
  label,
  value,
  placeholder,
  onSave,
  className = '',
}: {
  label: string
  value: string
  placeholder: string
  onSave(text: string): void
  className?: string
}) {
  return (
    <input
      key={value}
      defaultValue={value}
      aria-label={label}
      placeholder={placeholder}
      maxLength={TEXT_MAX}
      onBlur={e => e.target.value.trim() !== value && onSave(e.target.value.trim())}
      onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && e.currentTarget.blur()}
      className={`min-w-0 bg-transparent outline-none placeholder:text-current placeholder:opacity-60 ${className}`}
    />
  )
}

export function AddBox({ label, placeholder, onAdd }: { label: string; placeholder: string; onAdd(text: string): void }) {
  return (
    <form
      onSubmit={e => {
        e.preventDefault()
        const form = e.currentTarget
        const text = String(new FormData(form).get('text')).trim()
        if (!text) return
        onAdd(text)
        form.reset()
      }}
      className="flex min-w-0 flex-1 items-center gap-2 rounded-pill bg-surface-2 p-1.5 pl-4 text-text has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-accent"
    >
      <input
        name="text"
        maxLength={TEXT_MAX}
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
      />
      <button
        type="submit"
        aria-label={label}
        className={`grid size-9 shrink-0 place-items-center rounded-full bg-text text-bg transition-transform active:scale-90 ${focusRing}`}
      >
        <Plus aria-hidden="true" className="size-4" />
      </button>
    </form>
  )
}
