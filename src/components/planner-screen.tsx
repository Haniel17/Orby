'use client'

import { useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { PlannerSheet, type SheetTarget } from '@/components/planner-sheet'
import { dayOf, localToday } from '@/lib/money'
import { addDays, isoOf, itemsOn, layoutDay, minuteSpan, mondayOf, monthWeeks, type PlanItem } from '@/lib/planner'
import { useOrby } from '@/lib/store'
import type { OrbyState } from '@/lib/sample-data'

type View = 'day' | 'month'

const HOUR_PX = 56
const DAY_START = 7 * 60
const DAY_END = 22 * 60
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const utcFmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' })
const monthFmt = utcFmt({ month: 'long', year: 'numeric' })
const dayLabelFmt = utcFmt({ weekday: 'long', day: 'numeric', month: 'long' })

const KIND_LABEL: Record<PlanItem['kind'], string> = { task: 'Task', event: 'Event', due: 'Due', shift: 'Work' }
// Pastel fills per kind; text uses the theme's background colour, which contrasts with every pastel.
const KIND_FILL: Record<PlanItem['kind'], string> = { task: 'bg-pastel-2', event: 'bg-pastel-1', due: 'bg-pastel-3', shift: 'bg-pastel-4' }
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const pad = (n: number) => String(n).padStart(2, '0')
const timeText = (i: PlanItem) => (i.start === undefined ? '' : i.end ? `${i.start}–${i.end}` : i.start)
const countText = (n: number) => (n === 0 ? 'nothing planned' : n === 1 ? '1 item' : `${n} items`)

export function PlannerScreen() {
  const { state } = useOrby()
  const [view, setView] = useState<View>('day')
  const [selected, setSelected] = useState(() => localToday())
  const [sheet, setSheet] = useState<SheetTarget | null>(null)
  const todayIso = isoOf(localToday())
  const selectedIso = isoOf(selected)
  const items = itemsOn(state, selected)

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold wrap-break-word text-text">Stay on top of your week</h1>
          <p className="mt-1 text-sm text-muted">{monthFmt.format(selected)}</p>
          <Link href="/menu#work-schedule" className={`mt-2 inline-block text-sm font-semibold text-text underline underline-offset-4 ${focusRing}`}>
            Work schedule
          </Link>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => setSelected(localToday())}
            className={`min-h-11 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSheet({ mode: 'new', date: selectedIso })}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-accent px-4 text-sm font-semibold text-on-accent ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add
          </button>
        </div>
      </header>

      <div role="group" aria-label="View" className="flex gap-2">
        {(['day', 'month'] as const).map(v => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => setView(v)}
            className={`min-h-11 rounded-pill px-5 text-sm font-semibold capitalize ${focusRing} ${view === v ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'}`}
          >
            {v}
          </button>
        ))}
      </div>

      {view === 'day' ? (
        <DayView state={state} selected={selected} todayIso={todayIso} items={items} onSelect={setSelected} onOpen={setSheet} />
      ) : (
        <MonthView state={state} selected={selected} todayIso={todayIso} onSelect={d => { setSelected(d); setView('day') }} onMove={setSelected} />
      )}

      <PlannerSheet target={sheet} onClose={() => setSheet(null)} />
    </div>
  )
}

function DayView({
  state,
  selected,
  todayIso,
  items,
  onSelect,
  onOpen,
}: {
  state: OrbyState
  selected: Date
  todayIso: string
  items: PlanItem[]
  onSelect(d: Date): void
  onOpen(t: SheetTarget): void
}) {
  const weekStart = mondayOf(selected)
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const untimed = items.filter(i => i.start === undefined)
  const timed = items.filter(i => i.start !== undefined)

  const open = (item: PlanItem) => {
    const entry = state.planner.find(e => e.id === item.entryId)
    if (entry) onOpen({ mode: 'edit', entry })
  }

  return (
    <div className="grid gap-6 md:mx-auto md:w-full md:max-w-3xl">
      <WeekStrip state={state} week={week} selected={selected} todayIso={todayIso} onSelect={onSelect} onWeek={n => onSelect(addDays(selected, n))} />

      <section aria-labelledby="all-day-heading" className="flex flex-col gap-3">
        <h2 id="all-day-heading" className="text-sm font-semibold text-muted">
          All day
        </h2>
        {untimed.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {untimed.map(i => (
              <li key={i.key} className="min-w-0">
                <ItemChip item={i} onOpen={() => open(i)} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nothing without a time.</p>
        )}
      </section>

      <section aria-label="Timeline" className="rounded-card bg-surface p-4 sm:p-5">
        {timed.length === 0 && <p className="mb-3 text-sm text-muted">No timed items this day.</p>}
        <Timeline items={timed} onOpen={open} />
      </section>
    </div>
  )
}

// A chip for items without a time. Only the user's own entries are buttons; work and dues are read-only.
function ItemChip({ item, onOpen }: { item: PlanItem; onOpen(): void }) {
  const body = (
    <>
      <span className={`shrink-0 rounded-pill px-2.5 py-0.5 text-xs font-semibold text-on-pastel ${KIND_FILL[item.kind]}`}>{KIND_LABEL[item.kind]}</span>
      <span className="min-w-0 text-sm font-medium break-words text-text">{item.title}</span>
    </>
  )
  const cls = 'flex min-h-11 w-full min-w-0 items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2 text-left'
  if (item.entryId === undefined) return <div className={cls}>{body}</div>
  return (
    <button type="button" onClick={onOpen} className={`${cls} ${focusRing}`}>
      {body}
    </button>
  )
}

function WeekStrip({
  state,
  week,
  selected,
  todayIso,
  onSelect,
  onWeek,
}: {
  state: OrbyState
  week: Date[]
  selected: Date
  todayIso: string
  onSelect(d: Date): void
  onWeek(n: number): void
}) {
  const selectedIso = isoOf(selected)
  return (
    <div className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        aria-label="Previous week"
        onClick={() => onWeek(-7)}
        className={`grid size-11 shrink-0 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
      </button>
      <div role="group" aria-label="Week" className="grid min-w-0 flex-1 grid-cols-7 gap-1">
        {week.map((d, i) => {
          const iso = isoOf(d)
          const n = itemsOn(state, d).length
          const isSelected = iso === selectedIso
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={isSelected}
              aria-current={iso === todayIso ? 'date' : undefined}
              aria-label={`${dayLabelFmt.format(d)}, ${countText(n)}`}
              onClick={() => onSelect(d)}
              className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-xs ${focusRing} ${
                isSelected ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'
              } ${iso === todayIso && !isSelected ? 'ring-1 ring-accent' : ''}`}
            >
              <span className="font-medium">{WEEKDAYS[i]}</span>
              <span className="text-base font-semibold tabular-nums">{d.getUTCDate()}</span>
              <span aria-hidden="true" className={`size-1.5 rounded-full bg-current ${n === 0 ? 'opacity-0' : ''}`} />
            </button>
          )
        })}
      </div>
      <button
        type="button"
        aria-label="Next week"
        onClick={() => onWeek(7)}
        className={`grid size-11 shrink-0 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}
      >
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}

// Hour labels down the left; timed blocks sit side by side when they overlap, so nothing is hidden behind another.
function Timeline({ items, onOpen }: { items: PlanItem[]; onOpen(i: PlanItem): void }) {
  const spans = items.map(item => ({ item, ...minuteSpan({ start: item.start ?? '00:00', end: item.end }) }))
  const first = Math.min(DAY_START, ...spans.map(s => s.start))
  const last = Math.max(DAY_END, ...spans.map(s => s.end))
  const fromH = Math.floor(first / 60)
  const hours = Array.from({ length: Math.ceil(last / 60) - fromH }, (_, i) => fromH + i)
  const lanes = layoutDay(spans.map(s => ({ id: s.item.key, start: s.start, end: s.end })))

  return (
    <div className="relative ml-14" style={{ height: hours.length * HOUR_PX }}>
      {hours.map(h => (
        <div key={h} className="absolute inset-x-0 border-t border-border" style={{ top: (h - fromH) * HOUR_PX }}>
          <span className="absolute -top-2.5 -left-14 w-11 text-right text-xs text-muted tabular-nums">{pad(h)}:00</span>
        </div>
      ))}
      {spans.map(({ item, start, end }) => {
        const lane = lanes.get(item.key) ?? { lane: 0, lanes: 1 }
        const style: CSSProperties = {
          top: ((start - fromH * 60) / 60) * HOUR_PX + 1,
          height: Math.max(40, ((end - start) / 60) * HOUR_PX - 3),
          left: `calc(${(lane.lane / lane.lanes) * 100}% + 2px)`,
          width: `calc(${100 / lane.lanes}% - 4px)`,
        }
        const body = (
          <>
            <span className="block text-[0.7rem] font-semibold tabular-nums">{timeText(item)}</span>
            <span className="block min-w-0 text-sm leading-snug font-medium break-words line-clamp-3">{item.title}</span>
          </>
        )
        const cls = `absolute overflow-hidden rounded-2xl px-2.5 py-1.5 text-left text-on-pastel ${KIND_FILL[item.kind]}`
        if (item.entryId === undefined) {
          return (
            <div key={item.key} className={cls} style={style} aria-label={`${KIND_LABEL[item.kind]}, ${timeText(item)}, ${item.title}`}>
              {body}
            </div>
          )
        }
        return (
          <button key={item.key} type="button" onClick={() => onOpen(item)} className={`${cls} ${focusRing}`} style={style}>
            {body}
          </button>
        )
      })}
    </div>
  )
}

function MonthView({
  state,
  selected,
  todayIso,
  onSelect,
  onMove,
}: {
  state: OrbyState
  selected: Date
  todayIso: string
  onSelect(d: Date): void
  onMove(d: Date): void
}) {
  const selectedIso = isoOf(selected)
  const y = selected.getUTCFullYear()
  const m = selected.getUTCMonth()
  const moveMonth = (n: number) => onMove(new Date(dayOf(y, m + n, selected.getUTCDate())))
  const weeks = monthWeeks(selected)

  return (
    <section aria-label="Month" className="rounded-card bg-surface p-4 sm:p-5 md:mx-auto md:w-full md:max-w-3xl">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)} className={`grid size-11 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <p className="text-base font-semibold text-text" aria-live="polite">
          {monthFmt.format(selected)}
        </p>
        <button type="button" aria-label="Next month" onClick={() => moveMonth(1)} className={`grid size-11 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {WEEKDAYS.map(w => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((d, i) => {
          if (d === null) return <span key={`blank-${i}`} aria-hidden="true" />
          const iso = isoOf(d)
          const n = itemsOn(state, d).length
          const isSelected = iso === selectedIso
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={isSelected}
              aria-current={iso === todayIso ? 'date' : undefined}
              aria-label={`${dayLabelFmt.format(d)}, ${countText(n)}`}
              onClick={() => onSelect(d)}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl text-sm tabular-nums ${focusRing} ${
                isSelected ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'
              } ${iso === todayIso && !isSelected ? 'ring-1 ring-accent' : ''}`}
            >
              <span className="font-semibold">{d.getUTCDate()}</span>
              {n > 0 && (
                <span aria-hidden="true" className="flex items-center gap-1 text-[0.65rem]">
                  <span className="size-1.5 rounded-full bg-current" />
                  {n}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}
