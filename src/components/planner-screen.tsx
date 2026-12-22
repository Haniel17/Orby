'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import {
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ListChecks,
  Pencil,
  Plus,
  Receipt,
  TreePalm,
  type LucideIcon,
} from 'lucide-react'
import { clockText, DropMark, PlanDrag, usePlanDrag } from '@/components/plan-drag'
import { Roll } from '@/components/roll'
import { SayBox } from '@/components/say-box'
import { useUndoToast } from '@/components/undo-toast'
import { PlannerSheet, type SheetTarget } from '@/components/planner-sheet'
import { dayOf, localToday } from '@/lib/money'
import { weekNumbers } from '@/lib/orbit'
import { addDays, isoOf, itemsOn, minuteSpan, mondayOf, monthWeeks, splitClusters, type PlanItem, type Span } from '@/lib/planner'
import { useOrby } from '@/lib/store'
import { moduleOn, type OrbyState } from '@/lib/sample-data'

type View = 'day' | 'month'

const HOUR_PX = 56
// Laptop week grid: taller hours so cards have room for an icon, a title and a time.
const WEEK_HOUR_PX = 80
const DAY_START = 7 * 60
const DAY_END = 22 * 60
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const utcFmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' })
const monthFmt = utcFmt({ month: 'long', year: 'numeric' })
const dayLabelFmt = utcFmt({ weekday: 'long', day: 'numeric', month: 'long' })
const weekdayFmt = utcFmt({ weekday: 'long' })
const rangeFmt = utcFmt({ day: 'numeric', month: 'short' })

const KIND_LABEL: Record<PlanItem['kind'], string> = { task: 'Task', event: 'Event', due: 'Due', shift: 'Work' }
// Pastel fills per kind. Ink comes from --on-pastel, which passes AA on every pastel (tests/themes.test.ts).
const KIND_FILL: Record<PlanItem['kind'], string> = { task: 'bg-pastel-2', event: 'bg-pastel-1', due: 'bg-pastel-3', shift: 'bg-pastel-4' }
const KIND_ICON: Record<PlanItem['kind'], LucideIcon> = { task: ListChecks, event: CalendarDays, due: Receipt, shift: BriefcaseBusiness }
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
// Selected states also get a ring and bold text, so the state is not carried by colour alone.
const selectedCue = 'bg-accent font-semibold text-on-accent ring-2 ring-inset ring-text'
const pad = (n: number) => String(n).padStart(2, '0')
const timeText = (i: PlanItem) => (i.start === undefined ? '' : i.end ? `${i.start}–${i.end}` : i.start)
const countText = (n: number) => (n === 0 ? 'nothing planned' : n === 1 ? '1 item' : `${n} items`)
const dayMonth = (d: Date) => `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`
// ISO week number: the week belongs to the year of its Thursday.
const isoWeek = (d: Date) => {
  const thu = addDays(d, 3 - ((d.getUTCDay() + 6) % 7))
  return 1 + Math.floor((thu.getTime() - Date.UTC(thu.getUTCFullYear(), 0, 1)) / (7 * 86_400_000))
}
const hm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
const minOf = (group: Span[]) => Math.min(...group.map(s => s.start))
// The chip scrolls to its overlap list and moves focus there, so the list is reachable from the column.
const focusOverlap = (id: string) => {
  const el = document.getElementById(id)
  el?.scrollIntoView({ block: 'center' })
  el?.focus({ preventScroll: true })
}

export function PlannerScreen() {
  const { state, toggleHoliday, updatePlannerEntry } = useOrby()
  const { node: toast, notify } = useUndoToast()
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
  const holiday = state.holidays?.includes(selectedIso) ?? false
  const choose = (d: Date) => setPick(isoOf(d) === todayIso ? null : d)
  const [sheet, setSheet] = useState<SheetTarget | null>(null)
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const items = itemsOn(state, selected)
  const first = state.profile.name.trim().split(/\s+/)[0]
  const openItem = (item: PlanItem) => {
    const entry = state.planner.find(e => e.id === item.entryId)
    if (entry) setSheet({ mode: 'edit', entry })
  }

  // A plan dropped somewhere else keeps its length; Undo puts the old day and time back.
  const moveItem = (item: PlanItem, iso: string, start: number) => {
    const e = state.planner.find(x => x.id === item.entryId)
    if (!e?.start || (e.date === iso && e.start === clockText(start))) return
    const was = { date: e.date, title: e.title, kind: e.kind, start: e.start, end: e.end }
    const span = minuteSpan({ start: e.start, end: e.end })
    updatePlannerEntry(e.id, { ...was, date: iso, start: clockText(start), end: e.end && clockText(start + span.end - span.start) })
    const day = new Date(`${iso}T00:00:00Z`)
    notify(`Moved to ${iso === e.date ? '' : `${weekdayFmt.format(day)} at `}${clockText(start)}`, () => updatePlannerEntry(e.id, was))
  }

  return (
    <div className="flex min-w-0 flex-col gap-4 md:gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight wrap-break-word text-text md:text-4xl">
            {first ? `Stay up to date, ${first}` : 'Stay up to date'}
          </h1>
          <p className="mt-1 text-sm text-muted">{monthFmt.format(selected)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            id="planner-add"
            type="button"
            onClick={() => setSheet({ mode: 'new', date: selectedIso })}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-text px-5 text-sm font-semibold text-bg ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add event
          </button>
          {/* One tap takes the selected day off the work schedule; tapping again puts it back. */}
          {moduleOn(state.modules, 'work') && (
            <button
              type="button"
              aria-pressed={holiday}
              onClick={() => toggleHoliday(selectedIso)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill px-4 text-sm font-semibold transition-colors ${focusRing} ${
                holiday ? 'bg-pastel-4 text-on-pastel' : 'bg-surface text-text hover:bg-surface-2'
              }`}
            >
              <TreePalm aria-hidden="true" className="size-4" />
              {holiday ? 'Holiday' : 'Mark holiday'}
            </button>
          )}
          {moduleOn(state.modules, 'work') && (
            <Link
              href="/menu#work-schedule"
              aria-label="Edit work schedule"
              title="Work schedule"
              className={`grid size-11 place-items-center rounded-pill bg-surface text-text hover:bg-surface-2 ${focusRing}`}
            >
              <Pencil aria-hidden="true" className="size-4" />
            </Link>
          )}
        </div>
      </header>

      {/* The view switch keeps one place in every view: full width on phones, right-aligned from 768px. */}
      <div className="flex items-center gap-2">
        {view === 'day' && <WeekRange selected={selected} onWeek={n => choose(addDays(selected, n))} />}
        <div
          role="group"
          aria-label="View"
          className="grid flex-1 grid-cols-2 gap-1 rounded-pill bg-surface p-1 md:ml-auto md:w-56 md:flex-none"
        >
          {(['day', 'month'] as const).map(v => {
            const on = view === v
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                onClick={() => setView(v)}
                className={`h-10 rounded-pill text-sm transition-colors ${focusRing} ${on ? 'bg-text font-semibold text-bg' : 'font-medium text-muted hover:text-text'}`}
              >
                {v === 'month' ? (
                  'Month'
                ) : (
                  <>
                    {/* Phones show one day at a time; from 768px the same view is the whole week. */}
                    <span className="md:hidden">Day</span>
                    <span className="hidden md:inline">Week</span>
                  </>
                )}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          disabled={pick === null}
          onClick={() => setPick(null)}
          className={`h-12 shrink-0 rounded-pill bg-surface px-5 text-sm font-semibold text-text transition-colors hover:bg-surface-2 disabled:text-muted disabled:hover:bg-surface ${focusRing}`}
        >
          Today
        </button>
      </div>

      <div className="-mb-3 md:max-w-xl">
        <SayBox day={selected} label="Add a plan, typed the way you would say it" notify={notify} />
      </div>

      {view === 'day' ? (
        <PlanDrag onMove={moveItem}>
          <DayView
            state={state}
            selected={selected}
            todayIso={todayIso}
            nowMin={nowMin}
            items={items}
            onSelect={choose}
            onOpen={openItem}
            onAdd={start => setSheet({ mode: 'new', date: selectedIso, start })}
          />
          {moduleOn(state.modules, 'orbit') && <WeekInNumbers state={state} monday={mondayOf(selected)} />}
        </PlanDrag>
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
      {toast}
    </div>
  )
}

function WeekInNumbers({ state, monday }: { state: OrbyState; monday: Date }) {
  const n = weekNumbers(state, monday)
  const figures: [string, string][] = [
    ['Plans done', `${n.done}/${n.planned}`],
    ['Habits ticked', String(n.habits)],
    ['Glasses of water', String(n.water)],
    ['Sleep a night', n.sleep ? `${n.sleep}h` : '–'],
    ['Minutes moved', String(n.move)],
    ['Pages read', String(n.pages)],
  ]
  return (
    <section aria-labelledby="week-numbers" className="rounded-card bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="week-numbers" className="text-lg font-semibold text-text">
          The week in numbers
        </h2>
        <Link href="/home" className={`rounded-pill text-sm font-medium text-muted hover:text-text ${focusRing}`}>
          Open your day
        </Link>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-6">
        {figures.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="text-3xl font-bold tracking-tight text-text">
              <Roll value={value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// Laptop week switcher: the dark pill with the week's dates between its arrows.
function WeekRange({ selected, onWeek }: { selected: Date; onWeek(n: number): void }) {
  const mon = mondayOf(selected)
  const arrow = `grid size-9 place-items-center rounded-pill hover:bg-bg/15 ${focusRing}`
  return (
    <div className="hidden items-center gap-1 rounded-pill bg-text p-1 text-bg md:flex">
      <button type="button" aria-label="Previous week" onClick={() => onWeek(-7)} className={arrow}>
        <ChevronLeft aria-hidden="true" className="size-4" />
      </button>
      <p className="px-1 text-sm font-semibold tabular-nums" aria-live="polite">
        {rangeFmt.format(mon)} – {rangeFmt.format(addDays(mon, 6))}
      </p>
      <button type="button" aria-label="Next week" onClick={() => onWeek(7)} className={arrow}>
        <ChevronRight aria-hidden="true" className="size-4" />
      </button>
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
  onAdd,
}: {
  state: OrbyState
  selected: Date
  todayIso: string
  nowMin: number
  items: PlanItem[]
  onSelect(d: Date): void
  onOpen(i: PlanItem): void
  onAdd(start: string): void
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
          <p className="mb-6 text-sm text-muted">
            {timed.length === 0 ? 'Nothing planned yet. ' : ''}Tap an empty hour to add something. Hold a plan to move it.
          </p>
          <Timeline
            iso={isoOf(selected)}
            items={timed}
            nowMin={isoOf(selected) === todayIso ? nowMin : null}
            onOpen={onOpen}
            onAdd={onAdd}
          />
        </section>
      </div>

      {/* 768px and up: the plan's week grid, with each day in its own column. */}
      <div className="hidden md:block">
        <WeekGrid state={state} week={week} selected={selected} todayIso={todayIso} nowMin={nowMin} onSelect={onSelect} onOpen={onOpen} />
      </div>
    </>
  )
}

// A chip for items without a time. Only the user's own entries are buttons; work and dues are read-only.
function ItemChip({ item, onOpen }: { item: PlanItem; onOpen(): void }) {
  const body = (
    <>
      <span className={`shrink-0 rounded-pill px-2.5 py-0.5 text-xs font-semibold text-on-pastel ${KIND_FILL[item.kind]}`}>
        {KIND_LABEL[item.kind]}
      </span>
      <span translate="no" className="min-w-0 text-sm font-medium break-words text-text">
        {item.title}
      </span>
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
  const { drag } = usePlanDrag()
  const arrow = `grid size-10 shrink-0 place-items-center rounded-pill bg-surface text-text hover:bg-surface-2 ${focusRing}`
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="Previous week" onClick={() => onWeek(-7)} className={arrow}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <p className="text-sm font-semibold text-text tabular-nums" aria-live="polite">
          {rangeFmt.format(week[0])} – {rangeFmt.format(week[6])}
        </p>
        <button type="button" aria-label="Next week" onClick={() => onWeek(7)} className={arrow}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div role="group" aria-label="Week" className="grid grid-cols-7 gap-1.5">
        {week.map((d, i) => {
          const iso = isoOf(d)
          const n = itemsOn(state, d).length
          const isSelected = iso === selectedIso
          return (
            <button
              key={iso}
              type="button"
              data-day={iso}
              aria-pressed={isSelected}
              aria-current={iso === todayIso ? 'date' : undefined}
              aria-label={`${dayLabelFmt.format(d)}, ${countText(n)}`}
              onClick={() => onSelect(d)}
              className={`flex h-[4.25rem] min-w-0 flex-col items-center justify-center gap-1 rounded-2xl transition-[color,background-color,scale] ${
                drag && !drag.timed && drag.iso === iso ? 'glow scale-110' : ''
              } ${focusRing} ${
                isSelected ? selectedCue : 'bg-surface text-text hover:bg-surface-2'
              } ${iso === todayIso && !isSelected ? 'ring-1 ring-text ring-inset' : ''}`}
            >
              <span className={`text-[0.6875rem] font-medium ${isSelected ? '' : 'text-muted'}`}>{WEEKDAYS[i]}</span>
              <span className="text-base leading-none font-semibold tabular-nums">{d.getUTCDate()}</span>
              <span aria-hidden="true" className={`size-1 rounded-full bg-current ${n === 0 ? 'opacity-0' : ''}`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Phone timeline: hour labels down the left, overlapping items side by side up to three columns.
// Busier clusters are listed in full below the hours, so no title is hidden behind a scroll.
function Timeline({
  iso,
  items,
  nowMin,
  onOpen,
  onAdd,
}: {
  iso: string
  items: PlanItem[]
  nowMin: number | null // set only when the day shown is today
  onOpen(i: PlanItem): void
  onAdd(start: string): void
}) {
  const spans = items.map(item => ({ item, ...minuteSpan({ start: item.start ?? '00:00', end: item.end }) }))
  const first = Math.min(DAY_START, ...spans.map(s => s.start))
  const last = Math.max(DAY_END, ...spans.map(s => s.end))
  const fromH = Math.floor(first / 60)
  const hours = Array.from({ length: Math.ceil(last / 60) - fromH }, (_, i) => fromH + i)
  const { over } = splitClusters(items, 3)
  const showNow = nowMin !== null && nowMin >= fromH * 60 && nowMin < Math.ceil(last / 60) * 60

  return (
    <>
      <div data-day={iso} data-from={fromH} data-hour={HOUR_PX} className="relative ml-14" style={{ height: hours.length * HOUR_PX }}>
        {hours.map(h => (
          <div key={h} className="absolute inset-x-0 border-t border-border" style={{ top: (h - fromH) * HOUR_PX, height: HOUR_PX }}>
            <span
              className={`absolute -top-2.5 -left-14 w-11 text-right text-xs text-muted tabular-nums ${showNow && Math.abs(nowMin - h * 60) < 15 ? 'opacity-0' : ''}`}
            >
              {pad(h)}:00
            </span>
            {/* The empty hour itself is the add button; blocks drawn later sit on top of it. */}
            {h < 24 && (
              <button
                type="button"
                aria-label={`Add something at ${pad(h)}:00`}
                onClick={() => onAdd(`${pad(h)}:00`)}
                className={`absolute inset-0 rounded-lg transition-colors hover:bg-surface-2 active:bg-surface-2 ${focusRing}`}
              />
            )}
          </div>
        ))}
        <DropMark iso={iso} fromH={fromH} hourPx={HOUR_PX} />
        <Blocks items={items} fromH={fromH} hourPx={HOUR_PX} maxLanes={3} onOpen={onOpen} />
        {showNow && <NowLine min={nowMin} top={((nowMin - fromH * 60) / 60) * HOUR_PX} pill="-left-14" line="left-0 right-0" />}
      </div>
      {over.map((group, i) => (
        <OverlapGroup key={i} id={`phone-overlap-${i}`} group={group} onOpen={onOpen} />
      ))}
    </>
  )
}

// Laptop week: day cards across the top, then each day's blocks in its own column, two lanes at most.
function WeekGrid({
  state,
  week,
  selected,
  todayIso,
  nowMin,
  onSelect,
  onOpen,
}: {
  state: OrbyState
  week: Date[]
  selected: Date
  todayIso: string
  nowMin: number
  onSelect(d: Date): void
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
  const nowTop = ((nowMin - fromH * 60) / 60) * WEEK_HOUR_PX
  const showNow = cols.some(c => c.iso === todayIso) && nowMin >= fromH * 60 && nowMin < Math.ceil(last / 60) * 60
  const todayCol = cols.findIndex(c => c.iso === todayIso)
  const cols8 = 'grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] gap-2'
  const overs = cols.map(c => splitClusters(c.timed, 2).over)

  return (
    <>
      <section aria-label="Week" className="flex flex-col gap-3">
        <div className={cols8}>
          <div aria-hidden="true" className="flex flex-col items-center justify-center text-xs leading-tight text-muted">
            <span>W</span>
            <span className="tabular-nums">{isoWeek(week[0])}</span>
          </div>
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
                className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs transition-colors ${focusRing} ${
                  isSelected ? 'bg-text text-bg' : 'bg-surface text-text hover:bg-surface-2'
                } ${c.iso === todayIso && !isSelected ? 'ring-2 ring-accent ring-inset' : ''}`}
              >
                <span className={`font-medium ${isSelected ? '' : 'text-muted'}`}>{WEEKDAYS[i]}</span>
                <span className="text-base font-semibold tabular-nums">{dayMonth(c.d)}</span>
              </button>
            )
          })}
        </div>

        {cols.some(c => c.untimed.length > 0) && (
          <div className={`${cols8} items-start`}>
            <span className="pt-1.5 text-center text-xs text-muted">All day</span>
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

        <div className="relative">
          <div className={cols8} style={{ height: hours.length * WEEK_HOUR_PX }}>
            <div className="relative border-r border-border">
              {hours.map(h => (
                <span
                  key={h}
                  // The now pill sits in this gutter; an hour label right under it hides so the two never overlap.
                  className={`absolute right-2 -translate-y-1/2 text-xs text-muted tabular-nums ${showNow && Math.abs(nowMin - h * 60) < 15 ? 'opacity-0' : ''}`}
                  style={{ top: (h - fromH) * WEEK_HOUR_PX }}
                >
                  {pad(h)}:00
                </span>
              ))}
            </div>
            {cols.map((c, i) => (
              <div
                key={c.iso}
                data-day={c.iso}
                data-from={fromH}
                data-hour={WEEK_HOUR_PX}
                className={`relative min-w-0 rounded-2xl ${c.iso === selectedIso ? 'bg-surface/70' : 'bg-surface/30'}`}
              >
                <DropMark iso={c.iso} fromH={fromH} hourPx={WEEK_HOUR_PX} />
                <Blocks items={c.timed} fromH={fromH} hourPx={WEEK_HOUR_PX} maxLanes={2} onOpen={onOpen} />
                {overs[i].map((group, j) => (
                  <button
                    key={j}
                    type="button"
                    onClick={() => focusOverlap(`week-overlap-${c.iso}-${j}`)}
                    className={`absolute inset-x-1 z-20 truncate rounded-pill border border-border bg-surface px-2 py-0.5 text-left text-[0.65rem] font-semibold text-text ${focusRing}`}
                    style={{ top: ((minOf(group) - fromH * 60) / 60) * WEEK_HOUR_PX + 2 }}
                  >
                    +{group.length} listed below
                  </button>
                ))}
              </div>
            ))}
          </div>
          {showNow && (
            <NowLine
              min={nowMin}
              top={nowTop}
              pill="left-1"
              line="right-0 left-[3.75rem]"
              // Bold over today's own column: grid of a 3.5rem gutter and 7 columns with 0.5rem gaps.
              today={{
                left: `calc(4rem + ${todayCol} * ((100% - 7rem) / 7 + 0.5rem))`,
                width: 'calc((100% - 7rem) / 7)',
              }}
            />
          )}
        </div>
      </section>
      {cols.flatMap((c, i) =>
        overs[i].map((group, j) => (
          <OverlapGroup
            key={`${c.iso}-${j}`}
            id={`week-overlap-${c.iso}-${j}`}
            day={`${WEEKDAYS[i]} ${c.d.getUTCDate()}`}
            group={group}
            onOpen={onOpen}
          />
        )),
      )}
    </>
  )
}

// The time right now, drawn across the timeline: a pill with the time, a faint line across, and a solid line with a
// softly pulsing dot where today is. Moves each minute with the planner's clock.
function NowLine({
  min,
  top,
  pill,
  line,
  today,
}: {
  min: number
  top: number
  pill: string // where the time pill sits in the hour gutter
  line: string // the line's extent
  today?: { left: string; width: string } // week grid: today's column; the phone timeline is all today
}) {
  return (
    <div role="img" aria-label={`Now, ${hm(min)}`} className="pointer-events-none absolute inset-x-0 z-30" style={{ top }}>
      <span
        className={`absolute ${pill} z-10 -translate-y-1/2 rounded-pill bg-pastel-1 px-1.5 py-0.5 text-[0.65rem] font-semibold text-on-pastel tabular-nums`}
      >
        {hm(min)}
      </span>
      <span
        className={`absolute ${line} -translate-y-1/2 border-t ${today ? 'border-text/25' : 'border-text'} border-solid`}
        style={{ borderTopWidth: today ? 1 : 2 }}
      />
      <span className="absolute -translate-y-1/2" style={today ? { left: today.left, width: today.width } : { left: 0, right: 0 }}>
        <span className="absolute inset-x-0 top-0 -translate-y-1/2 border-t-2 border-text" />
        <span className="absolute top-0 left-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-text" />
        <span
          translate="no"
          className="absolute top-0 left-0 size-2.5 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full bg-text/40"
        />
      </span>
    </div>
  )
}

function AllDayChip({ item, onOpen }: { item: PlanItem; onOpen(): void }) {
  const cls = `block w-full min-w-0 truncate rounded-lg px-1.5 py-1 text-left text-xs font-medium text-on-pastel ${KIND_FILL[item.kind]}`
  if (item.entryId === undefined) return <div className={cls}>{item.title}</div>
  return (
    <button translate="no" type="button" onClick={onOpen} className={`${cls} ${focusRing}`}>
      {item.title}
    </button>
  )
}

// Positions the clusters that fit inside a column of hours starting at fromH, side by side.
function Blocks({
  items,
  fromH,
  hourPx,
  maxLanes,
  onOpen,
}: {
  items: PlanItem[]
  fromH: number
  hourPx: number
  maxLanes: number
  onOpen(i: PlanItem): void
}) {
  const { fit, lanes } = splitClusters(items, maxLanes)
  const yOf = (min: number) => ((min - fromH * 60) / 60) * hourPx

  return (
    <>
      {fit.map(s => {
        const lane = lanes.get(s.item.key) ?? { lane: 0, lanes: 1, cluster: 0 }
        const height = Math.max(40, ((s.end - s.start) / 60) * hourPx - 4)
        const style: CSSProperties = {
          top: yOf(s.start) + 2,
          height,
          left: `calc(${(lane.lane / lane.lanes) * 100}% + 2px)`,
          width: `calc(${100 / lane.lanes}% - 4px)`,
        }
        return <BlockCard key={s.item.key} item={s.item} onOpen={onOpen} className="absolute" style={style} compact={height < 96} />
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

// A card per item: an icon badge when there is room, then the title and its time.
function BlockCard({
  item,
  onOpen,
  className = '',
  style,
  full = false,
  compact = false,
}: {
  item: PlanItem
  onOpen(i: PlanItem): void
  className?: string
  style?: CSSProperties
  full?: boolean
  compact?: boolean
}) {
  const Icon = KIND_ICON[item.kind]
  const { drag, grab } = usePlanDrag()
  const body = (
    <>
      {!compact && (
        <span aria-hidden="true" className="mb-1.5 grid size-7 place-items-center rounded-full bg-white/55">
          <Icon className="size-3.5" />
        </span>
      )}
      <span
        translate="no"
        className={`min-w-0 text-[0.8125rem] font-semibold break-words ${full ? 'block leading-snug' : compact ? 'line-clamp-2 leading-tight @min-[4.25rem]:line-clamp-1' : 'line-clamp-3 leading-snug'}`}
      >
        <span className="strike" data-done={item.done}>
          {item.title}
        </span>
      </span>
      {/* A narrow lane has room for the start only, and a short one there for just the title. */}
      <span
        className={`text-[0.7rem] font-medium whitespace-nowrap tabular-nums opacity-80 ${compact ? 'hidden leading-none @min-[4.25rem]:block' : 'mt-0.5 block'}`}
      >
        <span className="@min-[4.25rem]:hidden">{item.start ?? timeText(item)}</span>
        <span className="hidden @min-[4.25rem]:inline">{timeText(item)}</span>
      </span>
    </>
  )
  const cls = `@container flex flex-col overflow-hidden rounded-2xl text-left text-on-pastel ${compact ? 'px-2.5 py-1' : 'px-3 py-2.5'} ${KIND_FILL[item.kind]} ${className}`
  if (item.entryId === undefined) {
    return (
      <div className={cls} style={style}>
        {body}
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      onPointerDown={e => !full && grab(e, item)}
      draggable={false}
      className={`${cls} transition-[filter,opacity] select-none [-webkit-touch-callout:none] hover:brightness-95 ${
        full ? '' : 'md:cursor-grab'
      } ${drag?.item.key === item.key ? 'opacity-35' : ''} ${focusRing}`}
      style={style}
    >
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
    <section aria-label="Month" className="rounded-card bg-surface p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => moveMonth(-1)}
          className={`grid size-11 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <p className="text-base font-semibold text-text" aria-live="polite">
          {monthFmt.format(selected)}
        </p>
        <button
          type="button"
          aria-label="Next month"
          onClick={() => moveMonth(1)}
          className={`grid size-11 place-items-center rounded-pill bg-surface-2 text-text ${focusRing}`}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {WEEKDAYS.map(w => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1 justify-items-center md:gap-1.5">
        {weeks.flat().map((d, i) => {
          if (d === null) return <span key={`blank-${i}`} aria-hidden="true" />
          const iso = isoOf(d)
          const all = itemsOn(state, d)
          const n = all.length
          const isSelected = iso === selectedIso
          // Wide screens list what's on, like a wall calendar; phones keep one coloured dot per item.
          const shown = all.slice(0, n > 3 ? 2 : 3)
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={isSelected}
              aria-current={iso === todayIso ? 'date' : undefined}
              aria-label={`${dayLabelFmt.format(d)}, ${countText(n)}`}
              onClick={() => onSelect(d)}
              className={`flex aspect-square max-h-16 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-2xl text-sm tabular-nums transition-colors md:aspect-auto md:max-h-none md:min-h-28 md:items-stretch md:justify-start md:gap-1 md:p-1.5 md:text-left ${focusRing} ${
                isSelected ? selectedCue : 'text-text hover:bg-surface-2 md:bg-surface-2/60'
              } ${iso === todayIso && !isSelected ? 'ring-1 ring-text ring-inset' : ''}`}
            >
              <span className={`md:px-1 ${isSelected ? 'font-bold' : 'font-semibold'}`}>{d.getUTCDate()}</span>
              <span aria-hidden="true" className="flex h-1 items-center gap-0.5 md:hidden">
                {all.slice(0, 3).map(it => (
                  <span key={it.key} className={`size-1.5 rounded-full ${KIND_FILL[it.kind]}`} />
                ))}
              </span>
              <span aria-hidden="true" className="hidden min-w-0 flex-col gap-1 md:flex">
                {shown.map(it => (
                  <span
                    translate="no"
                    key={it.key}
                    className={`truncate rounded-md px-1.5 py-0.5 text-[11px] leading-4 font-medium text-on-pastel ${KIND_FILL[it.kind]}`}
                  >
                    {it.start && <span className="font-semibold">{it.start} </span>}
                    {it.title}
                  </span>
                ))}
                {n > shown.length && <span className="px-1 text-[11px] font-medium opacity-70">+{n - shown.length} more</span>}
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
