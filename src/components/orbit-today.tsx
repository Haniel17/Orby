'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Droplet,
  Flame,
  Footprints,
  ListTodo,
  Mic,
  Minus,
  Moon,
  PenLine,
  Plus,
  Repeat2,
  Smile,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react'
import { Garden, Tree } from '@/components/orbit-garden'
import { AddBox, Field, RemoveButton, Tick, Tile, type Notify } from '@/components/orbit-parts'
import { Countdowns, Library, VisionBoard } from '@/components/orbit-shelf'
import { focusRing } from '@/components/plans-screens'
import { Roll } from '@/components/roll'
import { SayBox, useFiler, type Filed } from '@/components/say-box'
import {
  bump,
  dayParts,
  dayScore,
  daysSince,
  EMPTY_ORBIT,
  ENERGY,
  habitStreak,
  HABITS_MAX,
  LINE_MAX,
  logDay,
  MOODS,
  MOVE_GOAL,
  nextMark,
  SLEEP_GOAL,
  slip,
  WATER_GOAL,
  type DayLog,
  type Orbit,
  type Part,
} from '@/lib/orbit'
import { addDays, isoOf, itemsOn, mondayOf, type PlanItem } from '@/lib/planner'
import { moduleOn } from '@/lib/sample-data'
import { newId, useOrby } from '@/lib/store'
import { sortTasks } from '@/lib/tasks'

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' })
const monthFmt = fmt({ month: 'short' })
const weekdayFmt = fmt({ weekday: 'long' })
const shortFmt = fmt({ weekday: 'short', day: 'numeric', month: 'short' })
const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const hours = (n: number) => String(Math.round(n * 10) / 10)

interface Day {
  o: Orbit
  d: DayLog
  today: Date
  iso: string
  change(f: (o: Orbit) => Orbit): void
  log(patch: (d: DayLog) => DayLog): void
  notify: Notify
}

function useDay(today: Date, notify: Notify): Day {
  const { state, changeOrbit } = useOrby()
  const o = state.orbit ?? EMPTY_ORBIT
  const iso = isoOf(today)
  return { o, d: o.days[iso] ?? {}, today, iso, change: changeOrbit, log: p => changeOrbit(x => logDay(x, iso, p)), notify }
}

const column = 'flex min-w-0 flex-col gap-4 md:gap-5'

// Orbit's daily part: the garden and everything that changes from one day to the next.
export function DayTiles({ now, today, notify }: { now: Date; today: Date; notify: Notify }) {
  const { state } = useOrby()
  const day = useDay(today, notify)
  return (
    <div className={column}>
      <Garden now={now} today={today} />
      <div className="grid gap-4 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
        <div className={column}>
          <ClearHead notify={notify} />
          <TopThree {...day} />
          {moduleOn(state.modules, 'planner') && <Plan now={now} {...day} />}
        </div>
        <div className={column}>
          <Water {...day} />
          <Sleep {...day} />
          <Move {...day} />
          <CheckIn {...day} />
        </div>
        <div className="flex min-w-0 flex-col gap-4 md:col-span-2 md:gap-5 lg:max-xl:grid lg:max-xl:grid-cols-2 lg:max-xl:items-start xl:col-span-1">
          <Habits {...day} />
          {moduleOn(state.modules, 'tasks') && <TheList {...day} />}
          <OneLine {...day} />
        </div>
      </div>
    </div>
  )
}

// Orbit's Life view: the slower things, kept off Today so it stays short.
export function LifeTiles({ now, today, notify }: { now: Date; today: Date; notify: Notify }) {
  const day = useDay(today, notify)
  return (
    <div className={`dash-in ${column}`}>
      <div className="grid gap-4 md:gap-5 xl:grid-cols-2">
        <Library today={today} notify={notify} />
        <VisionBoard notify={notify} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 md:gap-5 xl:grid-cols-3">
        <div className={column}>
          <Tree now={now} />
        </div>
        <div className={column}>
          <Breathe {...day} />
          <Since {...day} />
        </div>
        <div className={`${column} md:max-xl:col-span-2`}>
          <Word {...day} />
          <Countdowns today={today} notify={notify} />
        </div>
      </div>
    </div>
  )
}

const PART_ICON: Record<Part['key'], LucideIcon> = {
  top: Star,
  plan: CalendarDays,
  habits: Repeat2,
  water: Droplet,
  sleep: Moon,
  move: Footprints,
  read: BookOpen,
  check: Smile,
  line: PenLine,
}

// The date, what's next and how far through the year it is, beside the day ring: each part of the day is a planet on it.
export function DayHero({ now, today, onPart }: { now: Date; today: Date; onPart(key: Part['key']): void }) {
  const { state } = useOrby()
  const iso = isoOf(today)
  const parts = dayParts(state, iso)
  const score = dayScore(state, iso)
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const next = moduleOn(state.modules, 'planner') ? itemsOn(state, today).find(i => i.start && i.start >= clock && !i.done) : undefined
  const year = today.getUTCFullYear()
  const begins = Date.UTC(year, 0, 1)
  const ends = Date.UTC(year + 1, 0, 1)
  const left = Math.round((ends - today.getTime()) / 86_400_000)
  const todo = parts.find(p => p.value < 1)

  return (
    <section
      aria-label="Your day"
      className="flex flex-col items-center gap-6 overflow-hidden rounded-card bg-linear-to-br from-header-from to-header-to p-6 text-on-header sm:flex-row sm:justify-between md:p-8"
    >
      <div className="flex w-full min-w-0 flex-col gap-1 sm:max-w-md">
        <p className="text-sm font-semibold opacity-80">{weekdayFmt.format(today)}</p>
        <p className="flex items-baseline gap-3 text-7xl leading-none font-extrabold tracking-tighter md:text-8xl">
          <span>{monthFmt.format(today)}</span>
          <Roll value={today.getUTCDate()} />
        </p>
        <p className="mt-3 truncate font-medium">
          {next ? (
            <>
              Next up: <span translate="no">{next.title}</span> at {next.start}
            </>
          ) : (
            'Nothing else on the clock today.'
          )}
        </p>
        <div
          role="progressbar"
          aria-label={`${year} so far`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(((today.getTime() - begins) / (ends - begins)) * 100)}
          className="mt-4 h-1.5 overflow-hidden rounded-pill bg-on-header/15"
        >
          <span
            className="tile-grow-x block h-full rounded-pill bg-on-header"
            style={{ width: `${((today.getTime() - begins) / (ends - begins)) * 100}%` }}
          />
        </div>
        <p className="mt-1 text-xs font-medium opacity-80">
          {left} {left === 1 ? 'day' : 'days'} to {year + 1}
        </p>
        {todo ? (
          <button
            type="button"
            onClick={() => onPart(todo.key)}
            className="mt-4 inline-flex min-h-11 items-center gap-2 self-start rounded-pill bg-on-header px-5 text-sm font-semibold text-header-from transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-header active:scale-[0.98]"
          >
            <span>
              <span>Do next</span>: <span>{todo.label}</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        ) : (
          <p className="mt-4 text-sm font-semibold">Everything done today. Enjoy your evening.</p>
        )}
      </div>

      <div className="relative size-60 shrink-0">
        <svg viewBox="0 0 240 240" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="120" cy="120" r="98" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="4" />
          <circle
            cx="120"
            cy="120"
            r="98"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={100 - score}
            strokeOpacity={score ? 1 : 0}
            className="ring-fill"
          />
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center">
          <p className="flex items-baseline justify-center text-6xl font-extrabold tracking-tighter">
            <Roll value={score} />
            <span className="text-2xl">%</span>
          </p>
          <p className="text-sm font-medium opacity-80">of today</p>
        </div>
        <ul>
          {parts.map((p, i) => {
            const Icon = PART_ICON[p.key]
            const lit = p.value >= 1
            return (
              <li key={p.key} className="planet" style={{ '--a': `${(i * 360) / parts.length}deg`, '--i': i } as CSSProperties}>
                <button
                  type="button"
                  aria-label={`${p.label}, ${Math.round(p.value * 100)}% done`}
                  title={p.label}
                  onClick={() => onPart(p.key)}
                  className="absolute top-[4px] left-1/2 -ml-[18px] block size-9 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-header"
                >
                  <span
                    key={String(lit)}
                    className={`relative grid size-full place-items-center overflow-hidden rounded-full border-2 border-on-header transition-colors ${
                      lit ? 'lit bg-on-header text-header-from' : 'bg-header-from text-on-header'
                    }`}
                  >
                    {/* Part of the way there shows as a level inside the planet. */}
                    {!lit && (
                      <span className="grow-bar absolute inset-x-0 bottom-0 bg-on-header/25" style={{ height: `${p.value * 100}%` }} />
                    )}
                    <Icon aria-hidden="true" className="relative size-4" />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

// Speech to text, only where the browser has it built in.
type Speech = {
  lang: string
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
const speechOf = () => {
  const w = window as unknown as Record<string, (new () => Speech) | undefined>
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

const EXAMPLES = ['Dentist tue 4pm', 'Gym every mon wed fri 7am', 'Pay rent 5 jan', 'Buy flowers']

function ClearHead({ notify }: { notify: Notify }) {
  const { state } = useOrby()
  const { on, file } = useFiler()
  const [text, setText] = useState('')
  const [filed, setFiled] = useState<Filed[]>([])
  const [listening, setListening] = useState(false)
  const speech = useRef<Speech | null>(null)
  useEffect(() => () => speech.current?.stop(), [])
  if (!on) return null

  const listen = () => {
    if (listening) return speech.current?.stop()
    const Rec = speechOf()
    if (!Rec) return
    const r = new Rec()
    r.lang = `${state.language ?? 'en'}-IN`
    r.onresult = e => setText(t => [t.trim(), e.results[0][0].transcript].filter(Boolean).join('\n'))
    r.onend = () => setListening(false)
    speech.current = r
    r.start()
    setListening(true)
  }
  const sort = () => {
    const lines = text
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .slice(0, 40)
    if (lines.length === 0) return
    const done = file(lines)
    setFiled(done.filed)
    setText('')
    notify(lines.length === 1 ? 'Sorted 1 thought' : `Sorted ${lines.length} thoughts`, () => {
      done.undo()
      setFiled([])
      setText(lines.join('\n'))
    })
  }

  return (
    <Tile id="clear" title="Clear your head" sub="One thought per line">
      <div className="relative">
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          rows={4}
          maxLength={3000}
          aria-label="Clear your head, one thought per line"
          placeholder="Everything on your mind…"
          className={`block w-full resize-none rounded-2xl bg-surface-2 p-4 pr-14 text-base text-text placeholder:text-muted ${focusRing}`}
        />
        {speechOf() && (
          <button
            type="button"
            aria-pressed={listening}
            aria-label={listening ? 'Stop listening' : 'Say it instead'}
            onClick={listen}
            className={`absolute right-2 bottom-2 grid size-11 place-items-center rounded-full transition-colors ${focusRing} ${
              listening ? 'mic-on bg-pastel-3 text-on-pastel' : 'text-muted hover:text-text'
            }`}
          >
            <Mic aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {EXAMPLES.map(x => (
          <button
            key={x}
            type="button"
            onClick={() => setText(t => [t.trim(), x].filter(Boolean).join('\n'))}
            className={`min-h-9 rounded-pill border border-border px-3 text-xs font-medium text-muted transition-colors hover:text-text ${focusRing}`}
          >
            {x}
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={!text.trim()}
        onClick={sort}
        className={`mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-pill font-semibold transition-[scale,background-color,box-shadow] active:scale-[0.98] ${focusRing} ${
          text.trim() ? 'glow bg-pastel-3 text-on-pastel' : 'bg-surface-2 text-muted'
        }`}
      >
        <Sparkles aria-hidden="true" className="size-4" />
        Sort it
      </button>
      {filed.length > 0 && !text && (
        <ul className="mt-4 flex flex-col gap-2">
          {filed.map((f, i) => (
            <li key={i} className="filed flex items-center gap-2 text-sm" style={{ '--i': i } as CSSProperties}>
              <span translate="no" className="min-w-0 truncate font-medium">
                {f.title}
              </span>
              <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-muted" />
              <span className="shrink-0 rounded-pill bg-pastel-2 px-2.5 py-0.5 text-xs font-semibold text-on-pastel">{f.where}</span>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  )
}

const TOP = ['The one thing', 'Then this', 'And this']
function TopThree({ d, log }: Day) {
  const top = TOP.map((_, i) => d.top?.[i] ?? { text: '', done: false })
  const set = (i: number, patch: Partial<(typeof top)[number]>) =>
    log(x => ({ top: TOP.map((_, k) => ({ ...(x.top?.[k] ?? { text: '', done: false }), ...(k === i ? patch : {}) })) }))
  return (
    <Tile id="top" title="Top 3" sub={`${top.filter(t => t.text && t.done).length} of 3`}>
      <ol className="flex flex-col gap-3">
        {top.map((t, i) => (
          <li key={i} className="flex min-w-0 items-center gap-4">
            <Tick on={t.done && Boolean(t.text)} label={`Done: ${t.text || TOP[i]}`} onToggle={() => t.text && set(i, { done: !t.done })} />
            <Field
              label={TOP[i]}
              value={t.text}
              placeholder={TOP[i]}
              onSave={text => set(i, { text, done: false })}
              className={`h-11 flex-1 border-b border-border transition-opacity focus:border-text ${i === 0 ? 'text-lg font-semibold' : ''} ${
                t.done && t.text ? 'line-through opacity-60' : ''
              }`}
            />
          </li>
        ))}
      </ol>
    </Tile>
  )
}

const partOfDay = (i: PlanItem) => (!i.start ? 'Any time' : i.start < '12:00' ? 'Morning' : i.start < '17:00' ? 'Afternoon' : 'Evening')
function Plan({ now, today, iso, notify }: Day & { now: Date }) {
  const { state, togglePlannerEntry, toggleTask } = useOrby()
  const items = itemsOn(state, today)
  const due = moduleOn(state.modules, 'tasks') ? state.tasks.filter(t => t.due === iso) : []
  const rows = [
    ...items.map(i => ({
      key: i.key,
      title: i.title,
      time: i.start,
      part: partOfDay(i),
      done: i.done ?? false,
      tick: i.entryId && (() => togglePlannerEntry(i.entryId!)),
    })),
    ...due.map(t => ({ key: t.id, title: t.title, time: undefined, part: 'Any time', done: t.done, tick: () => toggleTask(t.id) })),
  ]
  const own = rows.filter(r => r.tick)
  const clock = now.getHours() * 60 + now.getMinutes()
  return (
    <Tile id="plan" title="Today's plan" sub={own.length ? `${own.filter(r => r.done).length} of ${own.length}` : undefined}>
      {rows.length === 0 && <p className="mb-4 text-sm text-muted">Nothing planned yet. Type it below the way you would say it.</p>}
      {['Any time', 'Morning', 'Afternoon', 'Evening'].map(part => {
        const inPart = rows.filter(r => r.part === part)
        if (inPart.length === 0) return null
        return (
          <div key={part} className="mb-4">
            <h3 className="mb-2 text-xs font-semibold text-muted">{part}</h3>
            <ul className="flex flex-col gap-3 border-l-2 border-border pl-4">
              {inPart.map(r => {
                const past = r.time !== undefined && Number(r.time.slice(0, 2)) * 60 + Number(r.time.slice(3)) < clock
                return (
                  <li key={r.key} className="relative flex min-w-0 items-center gap-3">
                    <span aria-hidden="true" className={`absolute -left-[21px] size-2 rounded-full ${past ? 'bg-text' : 'bg-pastel-3'}`} />
                    {r.time && <span className="w-11 shrink-0 text-sm text-muted tabular-nums">{r.time}</span>}
                    <span translate="no" className="min-w-0 flex-1 wrap-break-word">
                      <span className="strike" data-done={r.done}>
                        {r.title}
                      </span>
                    </span>
                    {r.tick && <Tick on={r.done} label={`Done: ${r.title}`} onToggle={r.tick} />}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
      <SayBox day={today} label="Add to today" notify={notify} />
    </Tile>
  )
}

function Round({ label, onClick, strong = false, children }: { label: string; onClick(): void; strong?: boolean; children: ReactNode }) {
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

// One wave is 60 units long; the path runs two past the glass so it can drift without showing an end.
const WAVE = `M-60 0${' q 15 -5 30 0 t 30 0'.repeat(5)} V 200 H -60 Z`
const GLASS = 'M8 6 L26 146 Q27 154 36 154 H84 Q93 154 94 146 L112 6'
function Water({ d, log }: Day) {
  const n = d.water ?? 0
  const [drops, setDrops] = useState(0)
  const level = 150 - Math.min(n / WATER_GOAL, 1) * 128
  const add = (by: number) => {
    if (by > 0) setDrops(x => x + 1)
    log(bump('water', by))
  }
  return (
    <Tile id="water" title="Water" sub={n >= WATER_GOAL ? 'All in' : `${WATER_GOAL - n} to go`} tone="bg-pastel-2 text-on-pastel">
      <div className="flex items-center justify-between gap-4">
        <svg viewBox="0 -40 120 198" className="h-44 shrink-0 overflow-visible" aria-hidden="true">
          <clipPath id="glass">
            <path d={`${GLASS} Z`} />
          </clipPath>
          <path d={`${GLASS} Z`} className="fill-current opacity-[0.07]" />
          <g clipPath="url(#glass)">
            <g className="water-level" style={{ transform: `translateY(${n === 0 ? 160 : level}px)` }}>
              <path
                d={WAVE}
                className="water-wave fill-current opacity-25"
                style={{ animationDuration: '7s', animationDirection: 'reverse' }}
              />
              <path d={WAVE} className="water-wave fill-current opacity-45" />
            </g>
          </g>
          <path d={GLASS} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 26 L33 112" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="4" strokeLinecap="round" />
          {drops > 0 && (
            // A jug tips in from the side and pours down to the new level.
            <g key={drops}>
              <rect x="57" y="-20" width="6" height={level + 24} rx="3" className="water-pour fill-current" />
              <g className="water-jug">
                <path d="M66 -46 H104 L99 -10 Q98 -5 93 -5 H77 Q72 -5 71 -10 Z" className="fill-current opacity-25" />
                <path
                  d="M104 -40 Q118 -38 114 -26 Q111 -16 101 -18 M60 -48 H104 L99 -10 Q98 -5 93 -5 H77 Q72 -5 71 -10 L67 -40 Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </g>
            </g>
          )}
        </svg>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-4">
          <p className="flex items-baseline text-6xl font-extrabold tracking-tighter" aria-live="polite">
            <Roll value={n} />
            <span className="text-2xl font-semibold opacity-70">/{WATER_GOAL}</span>
          </p>
          <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: WATER_GOAL }, (_, i) => (
              <Droplet key={`${i}${i < n}`} className={`size-4 ${i < n ? 'lit fill-current' : 'opacity-40'}`} />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Round label="One glass less" onClick={() => add(-1)}>
              <Minus aria-hidden="true" className="size-4" />
            </Round>
            <Round label="Add a glass of water" strong onClick={() => add(1)}>
              <Plus aria-hidden="true" className="size-6" />
            </Round>
          </div>
        </div>
      </div>
    </Tile>
  )
}

function Sleep({ o, d, today, log }: Day) {
  const nights = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const slept = nights.map(n => o.days[isoOf(n)]?.sleep ?? 0)
  const logged = slept.filter(Boolean)
  const average = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0
  const top = Math.max(10, ...slept)
  return (
    <Tile id="sleep" title="Sleep" sub={average ? `7 night average ${hours(average)}h` : 'Last night'}>
      <div className="flex items-end justify-between gap-5">
        <div className="shrink-0">
          <p className="flex items-baseline text-5xl font-extrabold tracking-tighter" aria-live="polite">
            <Roll value={hours(d.sleep ?? 0)} />
            <span className="text-xl font-semibold text-muted">h</span>
          </p>
          <div className="mt-4 flex gap-2">
            <Round label="Half an hour less" onClick={() => log(bump('sleep', -0.5))}>
              <Minus aria-hidden="true" className="size-4" />
            </Round>
            {/* The first tap starts from a usual night rather than from nothing. */}
            <Round label="Half an hour more" onClick={() => log(x => bump('sleep', x.sleep ? 0.5 : 7)(x))}>
              <Plus aria-hidden="true" className="size-4" />
            </Round>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative flex h-32 items-end gap-2">
            <span
              aria-hidden="true"
              className="absolute inset-x-0 border-t-2 border-dashed border-muted/50"
              style={{ bottom: `${(SLEEP_GOAL / top) * 100}%` }}
            />
            {nights.map((n, i) => (
              <div
                key={isoOf(n)}
                role="img"
                aria-label={`${shortFmt.format(n)}: ${slept[i] ? `${hours(slept[i])} hours` : 'not logged'}`}
                className="flex h-full flex-1 items-end"
              >
                <span
                  className={`grow-bar w-full rounded-t-lg rounded-b-sm ${i === 6 ? 'glow bg-pastel-3' : 'bg-pastel-2'}`}
                  style={{ height: `${Math.max(3, (slept[i] / top) * 100)}%` }}
                />
              </div>
            ))}
          </div>
          <div aria-hidden="true" className="mt-2 flex gap-2 text-center text-xs text-muted">
            {nights.map((n, i) => (
              <span key={i} className={`flex-1 ${i === 6 ? 'font-bold text-text' : ''}`}>
                {LETTERS[n.getUTCDay()]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </Tile>
  )
}

function Steps({ steps, unit, onStep }: { steps: number[]; unit: string; onStep(n: number): void }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {steps.map(n => (
        <button
          key={n}
          type="button"
          aria-label={`${n > 0 ? 'Add' : 'Take off'} ${Math.abs(n)} ${unit}`}
          onClick={() => onStep(n)}
          className={`h-11 rounded-pill bg-current/10 font-semibold tabular-nums transition-transform active:scale-90 ${focusRing}`}
        >
          {n > 0 ? '+' : '−'}
          {Math.abs(n)}
        </button>
      ))}
    </div>
  )
}

function Move({ d, log }: Day) {
  const n = d.move ?? 0
  return (
    <Tile id="move" title="Movement" sub={n >= MOVE_GOAL ? 'Goal met' : `${MOVE_GOAL - n} min to go`} tone="bg-pastel-1 text-on-pastel">
      <div className="relative mx-auto mb-5 size-40">
        <svg viewBox="0 0 160 160" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="80" cy="80" r="68" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="14" />
          <circle
            cx="80"
            cy="80"
            r="68"
            fill="none"
            stroke="currentColor"
            strokeOpacity={n ? 1 : 0}
            strokeWidth="14"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray="100"
            strokeDashoffset={100 - Math.min(n / MOVE_GOAL, 1) * 100}
            className="ring-fill"
          />
        </svg>
        <div className="absolute inset-0 grid place-content-center text-center" aria-live="polite">
          <p className="text-4xl font-extrabold tracking-tighter">
            <Roll value={n} />
          </p>
          <p className="text-xs font-medium opacity-75">of {MOVE_GOAL} min</p>
        </div>
      </div>
      <Steps steps={[-10, -5, 5, 10]} unit="minutes" onStep={by => log(bump('move', by))} />
    </Tile>
  )
}

function CheckIn({ d, log }: Day) {
  const rows = [
    { key: 'mood', label: 'Mood', names: MOODS },
    { key: 'energy', label: 'Energy', names: ENERGY },
  ] as const
  return (
    <Tile id="check" title="Check-in">
      <div className="flex flex-col gap-4">
        {rows.map(r => (
          <div key={r.key} role="group" aria-label={r.label}>
            <p className="mb-2 text-sm font-medium text-muted">{r.label}</p>
            <div className="grid grid-cols-5 gap-1.5">
              {r.names.map((name, i) => {
                const on = d[r.key] === i + 1
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => log(() => ({ [r.key]: on ? undefined : i + 1 }))}
                    className={`flex min-w-0 flex-col items-center gap-2 rounded-2xl px-0.5 py-3 text-xs font-semibold transition-colors ${focusRing} ${
                      on ? 'glow bg-pastel-3 text-on-pastel' : 'bg-surface-2 text-text'
                    }`}
                  >
                    <span aria-hidden="true" className="flex h-5 items-end gap-0.5">
                      {[1, 2, 3, 4, 5].map(b => (
                        <span
                          key={b}
                          className={`grow-bar w-1 rounded-full bg-current ${b <= i + 1 ? '' : 'opacity-25'}`}
                          style={{ height: `${b <= i + 1 && on ? 25 + b * 15 : 15 + b * 8}%` }}
                        />
                      ))}
                    </span>
                    {name}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </Tile>
  )
}

function Habits({ o, d, today, iso, change, log, notify }: Day) {
  const week = Array.from({ length: 7 }, (_, i) => isoOf(addDays(mondayOf(today), i)))
  const ticked = o.habits.filter(h => d.habits?.includes(h.id)).length
  return (
    <Tile id="habits" title="Habits" sub={o.habits.length ? `${ticked}/${o.habits.length} today` : undefined}>
      <ul className="flex flex-col divide-y divide-border">
        {o.habits.map(h => {
          const on = d.habits?.includes(h.id) ?? false
          const run = habitStreak(o, h.id, today)
          return (
            <li key={h.id} className="flex min-w-0 items-center gap-3 py-2 pl-1">
              <Tick
                on={on}
                label={`Done today: ${h.name}`}
                onToggle={() => log(x => ({ habits: on ? x.habits?.filter(i => i !== h.id) : [...(x.habits ?? []), h.id] }))}
              />
              <div className="min-w-0 flex-1">
                <p translate="no" className="truncate font-medium">
                  {h.name}
                </p>
                <div aria-hidden="true" className="mt-1.5 flex gap-1.5">
                  {week.map(w => {
                    const hit = o.days[w]?.habits?.includes(h.id)
                    return (
                      <span
                        key={`${w}${hit}`}
                        className={`size-2.5 rounded-full ${hit ? 'lit bg-text' : 'bg-surface-2'} ${w === iso ? 'ring-2 ring-pastel-3 ring-offset-2 ring-offset-surface' : ''}`}
                      />
                    )
                  })}
                </div>
              </div>
              <span className="flex items-center gap-1 text-sm font-semibold" title="Days in a row">
                <Flame aria-hidden="true" className={`size-4 ${run ? '' : 'opacity-30'}`} />
                <Roll value={run} />
                <span className="sr-only">days in a row</span>
              </span>
              <RemoveButton
                label={`Remove ${h.name}`}
                onClick={() => {
                  const was = o.habits
                  change(x => ({ ...x, habits: x.habits.filter(i => i.id !== h.id) }))
                  notify(`Removed ${h.name}`, () => change(x => ({ ...x, habits: was })))
                }}
              />
            </li>
          )
        })}
      </ul>
      {o.habits.length < HABITS_MAX && (
        <div className="mt-3 flex">
          <AddBox
            label="Add a habit"
            placeholder="10 minutes outside"
            onAdd={name => {
              const id = newId()
              change(x => ({ ...x, habits: [...x.habits, { id, name }] }))
            }}
          />
        </div>
      )}
    </Tile>
  )
}

const LIST_SHOWN = 8
function TheList({ iso, notify }: Day) {
  const { state, addTask, toggleTask, updateTask, removeTask } = useOrby()
  // Ticked here just now: they stay in place, struck through, until you leave.
  const [ticked, setTicked] = useState<string[]>([])
  const rows = sortTasks(state.tasks.map(t => (ticked.includes(t.id) ? { ...t, done: false } : t))).filter(t => !t.done && t.due !== iso)
  const open = rows.filter(t => !ticked.includes(t.id) || !state.tasks.find(x => x.id === t.id)?.done).length
  return (
    <Tile id="list" title="The list" sub={`${open} open`}>
      <ul className="flex flex-col">
        {rows.slice(0, LIST_SHOWN).map(row => {
          const t = state.tasks.find(x => x.id === row.id)!
          const toggle = () => {
            toggleTask(t.id)
            setTicked(x => [...x, t.id])
          }
          return (
            <li key={t.id} className="flex min-h-12 min-w-0 items-center gap-4 pl-1">
              <Tick on={t.done} label={`Done: ${t.title}`} onToggle={toggle} />
              <span translate="no" className="line-clamp-2 min-w-0 flex-1 wrap-break-word">
                <span className="strike" data-done={t.done}>
                  {t.title}
                </span>
              </span>
              {t.done ? (
                <button
                  type="button"
                  onClick={toggle}
                  className={`balance-swap h-8 rounded-pill bg-surface-2 px-3 text-xs font-semibold ${focusRing}`}
                >
                  Undo
                </button>
              ) : (
                <span className="flex shrink-0">
                  {moduleOn(state.modules, 'planner') && (
                    <button
                      type="button"
                      aria-label={`Move ${t.title} to today`}
                      title="Move to today"
                      onClick={() => {
                        updateTask(t.id, { ...t, due: iso })
                        notify('Moved to today', () => updateTask(t.id, t))
                      }}
                      className={`grid size-11 place-items-center rounded-full text-muted hover:text-text ${focusRing}`}
                    >
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </button>
                  )}
                  <RemoveButton
                    label={`Remove ${t.title}`}
                    onClick={() => {
                      removeTask(t.id)
                      notify(`Removed ${t.title}`, () => addTask(t))
                    }}
                  />
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {rows.length > LIST_SHOWN && <p className="mb-3 text-sm text-muted">{rows.length - LIST_SHOWN} more in Tasks</p>}
      {rows.length === 0 && (
        <p className="mb-3 flex items-center gap-2 text-sm text-muted">
          <ListTodo aria-hidden="true" className="size-4" />
          Nothing waiting.
        </p>
      )}
      <div className="mt-3 flex">
        <AddBox label="Add to the list" placeholder="Something for later" onAdd={title => addTask({ title })} />
      </div>
    </Tile>
  )
}

const BREATH = { in: 4, out: 6 } // seconds
const MINUTES = [1, 3, 5, 10]
function Breathe({ d, log }: Day) {
  const [minutes, setMinutes] = useState(1)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [at, setAt] = useState(0) // seconds in
  const flower = useRef<HTMLButtonElement>(null)
  const finish = useRef(() => {})
  useEffect(() => {
    finish.current = () => {
      setStartedAt(null)
      // The points float up from the flower, since nobody is tapping by now.
      const r = flower.current?.getBoundingClientRect()
      if (r) dispatchEvent(new CustomEvent('orby:here', { detail: { x: r.left + r.width / 2, y: r.top + r.height / 2 } }))
      log(bump('breathe', minutes))
    }
  })
  useEffect(() => {
    if (startedAt === null) return
    const id = setInterval(() => {
      const s = (performance.now() - startedAt) / 1000
      setAt(s)
      if (s >= minutes * 60) finish.current()
    }, 200)
    return () => clearInterval(id)
  }, [startedAt, minutes])
  const on = startedAt !== null
  const inward = on && at % (BREATH.in + BREATH.out) < BREATH.in
  const left = Math.max(0, Math.ceil(minutes * 60 - at))
  return (
    <Tile id="breathe" title="Breathe" sub={d.breathe ? `${d.breathe} min today` : 'A minute is enough'} tone="bg-pastel-4 text-on-pastel">
      <button
        ref={flower}
        type="button"
        onClick={() => {
          setAt(0)
          setStartedAt(on ? null : performance.now())
        }}
        aria-label={on ? 'Stop breathing' : `Breathe for ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`}
        className={`relative mx-auto grid size-52 place-items-center rounded-full ${focusRing}`}
      >
        <span
          aria-hidden="true"
          className="breath absolute inset-0"
          style={{ scale: !on ? 0.72 : inward ? 1 : 0.5, transitionDuration: `${!on ? 0.6 : inward ? BREATH.in : BREATH.out}s` }}
        >
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className="breath-petal" style={{ '--a': `${i * 45}deg` } as CSSProperties} />
          ))}
        </span>
        <span className="relative text-lg font-semibold" aria-live="polite">
          {!on ? 'Begin' : inward ? 'Breathe in' : 'Breathe out'}
        </span>
      </button>
      {on ? (
        <p className="mt-4 grid h-11 place-items-center font-semibold tabular-nums">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
        </p>
      ) : (
        <div role="group" aria-label="Minutes" className="mt-4 grid grid-cols-4 gap-2">
          {MINUTES.map(m => (
            <button
              key={m}
              type="button"
              aria-pressed={m === minutes}
              onClick={() => setMinutes(m)}
              className={`h-11 rounded-pill text-sm font-semibold transition-colors ${focusRing} ${m === minutes ? 'bg-on-pastel text-pastel-4' : 'bg-on-pastel/10'}`}
            >
              {m} min
            </button>
          ))}
        </div>
      )}
    </Tile>
  )
}

function Since({ o, today, iso, change, notify }: Day) {
  return (
    <Tile id="since" title="Days since">
      <ul className="flex flex-col gap-5">
        {o.since.map(s => {
          const days = daysSince(s.from, today)
          const mark = nextMark(days)
          const was = o.since
          const undo = () => change(x => ({ ...x, since: was }))
          return (
            <li key={s.id} className="min-w-0">
              <div className="flex items-center gap-3">
                <p className="shrink-0 text-4xl font-extrabold tracking-tighter">
                  <Roll value={days} />
                </p>
                <div className="min-w-0 flex-1">
                  <p translate="no" className="truncate font-medium">
                    {s.name}
                  </p>
                  <p className="text-xs text-muted">
                    {mark - days} to go to {mark} · best {Math.max(s.best, days)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    change(x => slip(x, s.id, today))
                    notify('Starting again from today', undo)
                  }}
                  className={`h-9 shrink-0 rounded-pill bg-surface-2 px-3 text-xs font-semibold ${focusRing}`}
                >
                  Slipped
                </button>
                <RemoveButton
                  label={`Remove ${s.name}`}
                  onClick={() => {
                    change(x => ({ ...x, since: x.since.filter(i => i.id !== s.id) }))
                    notify(`Removed ${s.name}`, undo)
                  }}
                />
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-pill bg-surface-2">
                <span className="grow-bar block h-full rounded-pill bg-text" style={{ width: `${(days / mark) * 100}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
      {o.since.length < HABITS_MAX && (
        <div className={`flex ${o.since.length ? 'mt-5' : ''}`}>
          <AddBox
            label="Start counting"
            placeholder="No scrolling in bed"
            onAdd={name => {
              const id = newId()
              change(x => ({ ...x, since: [...x.since, { id, name, from: iso, best: 0 }] }))
            }}
          />
        </div>
      )}
    </Tile>
  )
}

function OneLine({ o, d, iso, log }: Day) {
  const before = Object.keys(o.days)
    .filter(k => k < iso && o.days[k].line)
    .sort()
    .reverse()
    .slice(0, 4)
  return (
    <Tile id="line" title="One line a day">
      <textarea
        key={d.line ?? ''}
        defaultValue={d.line}
        rows={2}
        maxLength={LINE_MAX}
        aria-label="What is worth remembering about today?"
        placeholder="What is worth remembering about today?"
        onBlur={e => {
          const line = e.target.value.trim()
          if (line !== (d.line ?? '')) log(() => ({ line: line || undefined }))
        }}
        className={`block w-full resize-none rounded-2xl bg-surface-2 p-4 text-base text-text placeholder:text-muted ${focusRing}`}
      />
      {before.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3">
          {before.map(k => (
            <li key={k} className="text-sm">
              <span className="text-xs text-muted">{shortFmt.format(new Date(`${k}T00:00:00Z`))}</span>
              <p translate="no" className="wrap-break-word">
                {o.days[k].line}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  )
}

// One word to steer the year by. In December it is already about the next one; last year's word makes way for a new one.
function Word({ o, today, change }: Day) {
  const now = today.getUTCFullYear()
  const word = o.word && o.word.year >= now ? o.word : { year: today.getUTCMonth() === 11 ? now + 1 : now, text: '' }
  const set = (patch: Partial<NonNullable<Orbit['word']>>) => change(x => ({ ...x, word: { ...word, ...patch } }))
  return (
    <Tile id="word" title={`My word for ${word.year}`} tone="bg-pastel-3 text-on-pastel">
      <Field
        label={`My word for ${word.year}`}
        value={word.text}
        placeholder="Steady"
        onSave={text => set({ text })}
        className="w-full text-5xl font-extrabold tracking-tighter"
      />
      {word.text && (
        <div className="balance-swap mt-4 block w-full">
          <Field
            label="What it means this year"
            value={word.goal ?? ''}
            placeholder="What it means this year"
            onSave={goal => set({ goal })}
            className="h-11 w-full border-b border-on-pastel/20"
          />
          <div className="mt-3 flex items-center gap-4">
            <Tick
              pastel
              on={word.done ?? false}
              label={`Done: ${word.step || 'next step'}`}
              onToggle={() => word.step && set({ done: !word.done })}
            />
            <Field
              label="The next step"
              value={word.step ?? ''}
              placeholder="The next step"
              onSave={step => set({ step, done: false })}
              className={`h-11 flex-1 ${word.done ? 'line-through opacity-60' : ''}`}
            />
          </div>
        </div>
      )}
    </Tile>
  )
}
