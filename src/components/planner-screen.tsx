'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { PlannerSheet, type SheetTarget } from '@/components/planner-sheet'
import { dayOf, localToday } from '@/lib/money'
import { addDays, isoOf, itemsOn, minuteSpan, mondayOf, monthWeeks, splitClusters, type PlanItem, type Span } from '@/lib/planner'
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
const rangeFmt = utcFmt({ day: 'numeric', month: 'short' })

const KIND_LABEL: Record<PlanItem['kind'], string> = { task: 'Task', event: 'Event', due: 'Due', shift: 'Work' }
// Pastel fills per kind. Ink comes from --on-pastel, which each theme sets to pass AA on every pastel.
const KIND_FILL: Record<PlanItem['kind'], string> = { task: 'bg-pastel-2', event: 'bg-pastel-1', due: 'bg-pastel-3', shift: 'bg-pastel-4' }
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
// Selected states also get a ring and bold text, so the state is not carried by colour alone.
const selectedCue = 'bg-accent font-semibold text-on-accent ring-2 ring-inset ring-text'
const pad = (n: number) => String(n).padStart(2, '0')
const timeText = (i: PlanItem) => (i.start === undefined ? '' : i.end ? `${i.start}–${i.end}` : i.start)
const countText = (n: number) => (n === 0 ? 'nothing planned' : n === 1 ? '1 item' : `${n} items`)
const hm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
const minOf = (group: Span[]) => Math.min(...group.map(s => s.start))
// The chip scrolls to its overlap list and moves focus there, so the list is reachable from the column.
const focusOverlap = (id: string) => {
  const el = document.getElementById(id)
  el?.scrollIntoView({ block: 'center' })
  el?.focus({ preventScroll: true })
}

export function PlannerScreen() {
  const { state } = useOrby()
  const [view, setView] = useState<View>('day')
  // Ticks once a minute so the now line moves and the day rolls over at midnight.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  // null means the selected day is today, so it follows the clock past midnight.
  const [pick, setPick] = useState<Date | null>(null)
  const today = localToday(now)
  const todayIso = isoOf(today)
  const selected = pick ?? today
  const selectedIso = isoOf(selected)
  const choose = (d: Date) => setPick(isoOf(d) === todayIso ? null : d)
  const [sheet, setSheet] = useState<SheetTarget | null>(null)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const items = itemsOn(state, selected)
  const openItem = (item: PlanItem) => {
    const entry = state.planner.find(e => e.id === item.entryId)
    if (entry) setSheet({ mode: 'edit', entry })
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold wrap-break-word text-text">Stay on top of your week</h1>
          <p className="mt-1 text-sm text-muted">{monthFmt.format(selected)}</p>
          <Link href="/menu#work-schedule" className="mt-2 inline-block text-sm font-semibold text-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
            Work schedule
          </Link>
        </div>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => setPick(null)} className={`min-h-11 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}>
            Today
          </button>
          <button
            id="planner-add"
            type="button"
            onClick={() => setSheet({ mode: 'new', date: selectedIso })}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-accent px-4 text-sm font-semibold text-on-accent ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add event
          </button>
        </div>
      </header>

      <div role="group" aria-label="View" className="flex gap-2">
        {(['day', 'month'] as const).map(v => {
          const on = view === v
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              onClick={() => setView(v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill px-5 text-sm capitalize ${focusRing} ${on ? selectedCue : 'bg-surface-2 font-medium text-text'}`}
            >
              {on && <Check aria-hidden="true" className="size-4" />}
              {v}
            </button>
          )
        })}
      </div>

      {view === 'day' ? (
        <DayView
          state={state}
          selected={selected}
          todayIso={todayIso}
          nowMin={nowMin}
          items={items}
          onSelect={choose}
          onOpen={openItem}
        />
      ) : (
        <MonthView
          state={state}
          selected={selected}
          todayIso={todayIso}
          onSelect={d => {
            choose(d)
            setView('day')
          }}
          onMove={choose}
        />
      )}

      <PlannerSheet target={sheet} onClose={() => setSheet(null)} />
    </div>
  )
}

function DayView({
  state,
  selected,
  todayIso,
  nowMin,
  items,
  onSelect,
  onOpen,
}: {
  state: OrbyState
  selected: Date
  todayIso: string
  nowMin: number
  items: PlanItem[]
  onSelect(d: Date): void
  onOpen(i: PlanItem): void
}) {
  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(selected), i))
  const onWeek = (n: number) => onSelect(addDays(selected, n))
  const untimed = items.filter(i => i.start === undefined)
  const timed = items.filter(i => i.start !== undefined)

  return (
    <>
      {/* Phones: week strip, then the selected day as a list and timeline. */}
      <div className="flex flex-col gap-4 md:gap-6 md:hidden">
        <WeekStrip state={state} week={week} selected={selected} todayIso={todayIso} onSelect={onSelect} onWeek={onWeek} />
        <section aria-labelledby="all-day-heading" className="flex flex-col gap-3">
          <h2 id="all-day-heading" className="text-sm font-semibold text-muted">
            All day
          </h2>
          {untimed.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {untimed.map(i => (
                <li key={i.key} className="min-w-0">
                  <ItemChip item={i} onOpen={() => onOpen(i)} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nothing without a time.</p>
          )}
        </section>
        <section className="rounded-card bg-surface p-4 sm:p-5">
          {timed.length === 0 && <p className="mb-3 text-sm text-muted">No timed items this day.</p>}
          <Timeline items={timed} onOpen={onOpen} />
        </section>
      </div>

      {/* 768px and up: the plan's week grid, with each day in its own column. */}
      <div className="hidden md:block">
        <WeekGrid state={state} week={week} selected={selected} todayIso={todayIso} nowMin={nowMin} onSelect={onSelect} onWeek={onWeek} onOpen={onOpen} />
      </div>
    </>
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
      <button type="button" aria-label="Previous week" onClick={() => onWeek(-7)} className={`grid size-11 shrink-0 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}>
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
                isSelected ? selectedCue : 'bg-surface-2 text-text'
              } ${iso === todayIso && !isSelected ? 'ring-1 ring-text' : ''}`}
            >
              <span className="font-medium">{WEEKDAYS[i]}</span>
              <span className="text-base font-semibold tabular-nums">{d.getUTCDate()}</span>
              <span aria-hidden="true" className={`size-1.5 rounded-full bg-current ${n === 0 ? 'opacity-0' : ''}`} />
            </button>
          )
        })}
      </div>
      <button type="button" aria-label="Next week" onClick={() => onWeek(7)} className={`grid size-11 shrink-0 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}>
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </div>
  )
}

// Phone timeline: hour labels down the left, overlapping items side by side up to three columns.
// Busier clusters are listed in full below the hours, so no title is hidden behind a scroll.
function Timeline({ items, onOpen }: { items: PlanItem[]; onOpen(i: PlanItem): void }) {
  const spans = items.map(item => ({ item, ...minuteSpan({ start: item.start ?? '00:00', end: item.end }) }))
  const first = Math.min(DAY_START, ...spans.map(s => s.start))
  const last = Math.max(DAY_END, ...spans.map(s => s.end))
  const fromH = Math.floor(first / 60)
  const hours = Array.from({ length: Math.ceil(last / 60) - fromH }, (_, i) => fromH + i)
  const { over } = splitClusters(items, 3)

  return (
    <>
      <div className="relative ml-14" style={{ height: hours.length * HOUR_PX }}>
        {hours.map(h => (
          <div key={h} className="absolute inset-x-0 border-t border-border" style={{ top: (h - fromH) * HOUR_PX }}>
            <span className="absolute -top-2.5 -left-14 w-11 text-right text-xs text-muted tabular-nums">{pad(h)}:00</span>
          </div>
        ))}
        <Blocks items={items} fromH={fromH} maxLanes={3} onOpen={onOpen} />
      </div>
      {over.map((group, i) => (
        <OverlapGroup key={i} id={`phone-overlap-${i}`} group={group} onOpen={onOpen} />
      ))}
    </>
  )
}

// Week grid column: the same blocks, with a two-lane cap because each column is narrow.
function WeekGrid({
  state,
  week,
  selected,
  todayIso,
  nowMin,
  onSelect,
  onWeek,
  onOpen,
}: {
  state: OrbyState
  week: Date[]
  selected: Date
  todayIso: string
  nowMin: number
  onSelect(d: Date): void
  onWeek(n: number): void
  onOpen(i: PlanItem): void
}) {
  const selectedIso = isoOf(selected)
  const cols = week.map(d => {
    const all = itemsOn(state, d)
    return { d, iso: isoOf(d), untimed: all.filter(i => i.start === undefined), timed: all.filter(i => i.start !== undefined) }
  })
  const spans = cols.flatMap(c => c.timed.map(t => minuteSpan({ start: t.start ?? '00:00', end: t.end })))
  const first = Math.min(DAY_START, ...spans.map(s => s.start))
  const last = Math.max(DAY_END, ...spans.map(s => s.end))
  const fromH = Math.floor(first / 60)
  const hours = Array.from({ length: Math.ceil(last / 60) - fromH }, (_, i) => fromH + i)
  const nowTop = ((nowMin - fromH * 60) / 60) * HOUR_PX
  const showNow = nowMin >= fromH * 60 && nowMin < Math.ceil(last / 60) * 60
  const cols8 = 'grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] gap-1'
  const overs = cols.map(c => splitClusters(c.timed, 2).over)

  return (
    <>
      <section aria-label="Week" className="flex flex-col gap-3 rounded-card bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label="Previous week" onClick={() => onWeek(-7)} className={`grid size-11 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}>
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <p className="text-sm font-semibold text-text">
            {rangeFmt.format(week[0])} – {rangeFmt.format(week[6])}
          </p>
          <button type="button" aria-label="Next week" onClick={() => onWeek(7)} className={`grid size-11 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}>
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>

        <div className={cols8}>
          <span aria-hidden="true" />
          {cols.map((c, i) => {
            const isSelected = c.iso === selectedIso
            const n = c.untimed.length + c.timed.length
            return (
              <button
                key={c.iso}
                type="button"
                aria-pressed={isSelected}
                aria-current={c.iso === todayIso ? 'date' : undefined}
                aria-label={`${dayLabelFmt.format(c.d)}, ${countText(n)}`}
                onClick={() => onSelect(c.d)}
                className={`flex min-h-12 min-w-0 flex-col items-center justify-center rounded-xl text-xs ${focusRing} ${isSelected ? selectedCue : 'bg-surface-2 text-text'} ${c.iso === todayIso && !isSelected ? 'ring-1 ring-text' : ''}`}
              >
                <span className="font-medium">{WEEKDAYS[i]}</span>
                <span className="text-sm font-semibold tabular-nums">{c.d.getUTCDate()}</span>
              </button>
            )
          })}
        </div>

        {cols.some(c => c.untimed.length > 0) && (
          <div className={`${cols8} items-start`}>
            <span className="pt-1 text-xs text-muted">All day</span>
            {cols.map(c => (
              <ul key={c.iso} className="flex min-w-0 flex-col gap-1">
                {c.untimed.map(i => (
                  <li key={i.key} className="min-w-0">
                    <AllDayChip item={i} onOpen={() => onOpen(i)} />
                  </li>
                ))}
              </ul>
            ))}
          </div>
        )}

        <div className={cols8} style={{ height: hours.length * HOUR_PX }}>
          <div className="relative">
            {hours.map(h => (
              <span key={h} className="absolute -top-2.5 right-1 text-xs text-muted tabular-nums" style={{ top: (h - fromH) * HOUR_PX }}>
                {pad(h)}:00
              </span>
            ))}
          </div>
          {cols.map((c, i) => (
            <div key={c.iso} className="relative min-w-0 rounded-xl bg-surface-2">
              {hours.map(h => (
                <div key={h} className="absolute inset-x-0 border-t border-border" style={{ top: (h - fromH) * HOUR_PX }} />
              ))}
              <Blocks items={c.timed} fromH={fromH} maxLanes={2} onOpen={onOpen} />
              {overs[i].map((group, j) => (
                <button
                  key={j}
                  type="button"
                  onClick={() => focusOverlap(`week-overlap-${c.iso}-${j}`)}
                  className={`absolute inset-x-1 z-20 truncate rounded-pill border border-border bg-surface px-2 py-0.5 text-left text-[0.65rem] font-semibold text-text ${focusRing}`}
                  style={{ top: ((minOf(group) - fromH * 60) / 60) * HOUR_PX + 2 }}
                >
                  +{group.length} listed below
                </button>
              ))}
              {showNow && c.iso === todayIso && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-dashed border-text" style={{ top: nowTop }} />
              )}
            </div>
          ))}
        </div>
      </section>
      {cols.flatMap((c, i) =>
        overs[i].map((group, j) => (
          <OverlapGroup key={`${c.iso}-${j}`} id={`week-overlap-${c.iso}-${j}`} day={`${WEEKDAYS[i]} ${c.d.getUTCDate()}`} group={group} onOpen={onOpen} />
        )),
      )}
    </>
  )
}

function AllDayChip({ item, onOpen }: { item: PlanItem; onOpen(): void }) {
  const cls = `block w-full min-w-0 truncate rounded-lg px-1.5 py-1 text-left text-xs font-medium text-on-pastel ${KIND_FILL[item.kind]}`
  if (item.entryId === undefined) return <div className={cls}>{item.title}</div>
  return (
    <button type="button" onClick={onOpen} className={`${cls} ${focusRing}`}>
      {item.title}
    </button>
  )
}

// Positions the clusters that fit inside a column of hours starting at fromH, side by side.
function Blocks({ items, fromH, maxLanes, onOpen }: { items: PlanItem[]; fromH: number; maxLanes: number; onOpen(i: PlanItem): void }) {
  const { fit, lanes } = splitClusters(items, maxLanes)
  const yOf = (min: number) => ((min - fromH * 60) / 60) * HOUR_PX

  return (
    <>
      {fit.map(s => {
        const lane = lanes.get(s.item.key) ?? { lane: 0, lanes: 1, cluster: 0 }
        const style: CSSProperties = {
          top: yOf(s.start) + 1,
          height: Math.max(40, ((s.end - s.start) / 60) * HOUR_PX - 3),
          left: `calc(${(lane.lane / lane.lanes) * 100}% + 2px)`,
          width: `calc(${100 / lane.lanes}% - 4px)`,
        }
        return <BlockCard key={s.item.key} item={s.item} onOpen={onOpen} className="absolute" style={style} />
      })}
    </>
  )
}

// A full, unscrolled list of one overlapping cluster. Every card keeps its own time and full title.
function OverlapGroup({ id, day, group, onOpen }: { id: string; day?: string; group: Span[]; onOpen(i: PlanItem): void }) {
  const headingId = `${id}-heading`
  const to = Math.max(...group.map(s => s.end))
  return (
    <section id={id} aria-labelledby={headingId} tabIndex={-1} className="mt-3 flex flex-col gap-2 rounded-card bg-surface-2 p-3">
      <h2 id={headingId} className="text-sm font-semibold text-text">
        {day ? `${day}, ` : ''}Overlapping at {hm(minOf(group))}–{hm(to)} · {group.length} items
      </h2>
      <ul className="flex flex-col gap-2">
        {group.map(s => (
          <li key={s.item.key} className="min-w-0">
            <BlockCard item={s.item} onOpen={onOpen} className="min-h-11 w-full" full />
          </li>
        ))}
      </ul>
    </section>
  )
}

function BlockCard({
  item,
  onOpen,
  className = '',
  style,
  full = false,
}: {
  item: PlanItem
  onOpen(i: PlanItem): void
  className?: string
  style?: CSSProperties
  full?: boolean
}) {
  const body = (
    <>
      <span className="block text-[0.7rem] font-semibold tabular-nums">{timeText(item)}</span>
      <span className={`block min-w-0 text-sm leading-snug font-medium break-words ${full ? '' : 'line-clamp-3'}`}>{item.title}</span>
    </>
  )
  const cls = `overflow-hidden rounded-2xl px-2.5 py-1.5 text-left text-on-pastel ${KIND_FILL[item.kind]} ${className}`
  if (item.entryId === undefined) {
    return (
      <div className={cls} style={style}>
        {body}
      </div>
    )
  }
  return (
    <button type="button" onClick={() => onOpen(item)} className={`${cls} ${focusRing}`} style={style}>
      {body}
    </button>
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
                isSelected ? selectedCue : 'bg-surface-2 text-text'
              } ${iso === todayIso && !isSelected ? 'ring-1 ring-text' : ''}`}
            >
              <span className={isSelected ? 'font-bold' : 'font-semibold'}>{d.getUTCDate()}</span>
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
