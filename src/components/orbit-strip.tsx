'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flower2,
  Hourglass,
  Images,
  Minus,
  Plus,
  Puzzle,
  Trophy,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import { initials } from '@/components/avatar'
import { Field, Round, Tick, useDay, type Day, type Notify } from '@/components/orbit-parts'
import { focusRing } from '@/components/plans-screens'
import { Roll } from '@/components/roll'
import { callBoard, useBoard } from '@/lib/board'
import {
  bump,
  dayParts,
  dayScore,
  ENERGY,
  LINE_MAX,
  MOODS,
  MOVE_GOAL,
  PAGES_GOAL,
  setTop,
  shelfOf,
  SLEEP_GOAL,
  TOP,
  WATER_GOAL,
} from '@/lib/orbit'
import { addDays, isoOf, itemsOn } from '@/lib/planner'
import { moduleOn } from '@/lib/sample-data'
import { useOrby } from '@/lib/store'
import { localNow } from '@/lib/tasks'

const HABITS_SHOWN = 3
const hours = (n: number) => String(Math.round(n * 10) / 10)
const plain = 'bg-surface text-text'

// Home's row of daily tiles: each one logs with a tap where it stands, and its title opens the full version. It
// scrolls sideways, by finger, trackpad or, on wide screens, the arrows.
export function OrbitStrip({ now, today, notify }: { now: Date; today: Date; notify: Notify }) {
  const day = useDay(today, notify)
  const row = useRef<HTMLUListElement>(null)
  const move = (by: number) => row.current?.scrollBy({ left: by * row.current.clientWidth * 0.8, behavior: 'smooth' })
  const arrow = `hidden size-11 place-items-center rounded-full bg-surface text-text transition-colors hover:bg-surface-2 md:grid ${focusRing}`
  return (
    <section aria-labelledby="strip-heading" className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="strip-heading" className="text-lg font-semibold text-text">
          Your day
        </h2>
        <div className="flex items-center gap-2">
          <Link
            href="/orbit"
            className={`inline-flex min-h-11 items-center gap-1 rounded-pill px-2 text-sm font-medium text-muted hover:text-text ${focusRing}`}
          >
            Open Orbit
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          <button type="button" aria-label="Scroll back" onClick={() => move(-1)} className={arrow}>
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <button type="button" aria-label="Scroll on" onClick={() => move(1)} className={arrow}>
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
      <ul
        ref={row}
        className="-mx-4 -my-2 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto overscroll-x-contain px-4 py-2 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:gap-4 md:px-0"
      >
        <Water {...day} />
        <Score now={now} today={today} />
        <Habits {...day} />
        <Race />
        <Sleep {...day} />
        <Move {...day} />
        <CheckIn {...day} />
        <TopThree {...day} />
        <Reading {...day} />
        <OneLine {...day} />
        <More />
      </ul>
    </section>
  )
}

// One tile: its title is the way in, `wide` ones hold more than a number and two buttons.
function Card({
  href,
  title,
  sub,
  tone = plain,
  wide = false,
  children,
}: {
  href: string
  title: string
  sub?: string
  tone?: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <li
      className={`relative isolate flex h-52 shrink-0 snap-start flex-col justify-between gap-2 overflow-hidden rounded-card p-4 ${wide ? 'w-68' : 'w-39'} ${tone}`}
    >
      <Link href={href} className={`-m-2 flex min-h-9 items-center justify-between gap-2 rounded-xl p-2 ${focusRing}`}>
        <h3 className="truncate font-semibold">{title}</h3>
        {sub && <span className="shrink-0 text-xs font-medium opacity-75">{sub}</span>}
      </Link>
      {children}
    </li>
  )
}

function Ring({ value, size, children }: { value: number; size: string; children: ReactNode }) {
  return (
    <span className={`relative grid shrink-0 place-items-center ${size}`}>
      <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r="32" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="6" />
        <circle
          cx="36"
          cy="36"
          r="32"
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset={100 - Math.min(value, 100)}
          strokeOpacity={value ? 1 : 0}
          className="ring-fill"
        />
      </svg>
      {children}
    </span>
  )
}

// How much of the day is done, the first thing left and what is next on the clock.
function Score({ now, today }: { now: Date; today: Date }) {
  const { state } = useOrby()
  const iso = isoOf(today)
  const score = dayScore(state, iso)
  const left = dayParts(state, iso).filter(p => p.value < 1)
  const next = moduleOn(state.modules, 'planner')
    ? itemsOn(state, today).find(i => i.start && i.start >= localNow(now).slice(11, 16) && !i.done)
    : undefined
  return (
    <Card
      href="/orbit"
      title="Today"
      sub={left.length ? `${left.length} to go` : 'All done'}
      wide
      tone="bg-linear-to-br from-header-from to-header-to text-on-header"
    >
      <div className="flex items-center gap-4">
        <Ring value={score} size="size-22">
          <span className="text-xl font-bold tabular-nums">{score}%</span>
        </Ring>
        <p className="min-w-0 text-sm">
          <span className="block opacity-80">{left.length ? 'Do next' : 'Nicely done'}</span>
          <span className="block truncate text-lg font-semibold">{left[0]?.label ?? 'Rest up'}</span>
        </p>
      </div>
      <p className="truncate text-sm font-medium">
        {next ? (
          <>
            {next.start} · <span translate="no">{next.title}</span>
          </>
        ) : (
          'Nothing else on the clock today.'
        )}
      </p>
    </Card>
  )
}

// The tile itself is the glass: it fills as you drink.
function Water({ d, log }: Day) {
  const n = d.water ?? 0
  return (
    <Card href="/orbit#orbit-water" title="Water" tone="bg-pastel-2 text-on-pastel">
      <span
        aria-hidden="true"
        className="water-level absolute inset-0 -z-10"
        style={{ transform: `translateY(${n ? 100 - Math.min(n / WATER_GOAL, 1) * 100 : 105}%)` }}
      >
        <svg viewBox="0 0 120 8" preserveAspectRatio="none" className="absolute inset-x-0 bottom-full h-2 w-full fill-current opacity-15">
          <path d="M0 8 Q15 -2 30 4 T60 4 T90 4 T120 4 V8 Z" />
        </svg>
        <span className="block size-full bg-current opacity-15" />
      </span>
      <p className="flex items-baseline text-5xl font-extrabold tracking-tighter" aria-live="polite">
        <Roll value={n} />
        <span className="text-xl font-semibold opacity-70">/{WATER_GOAL}</span>
      </p>
      <div className="flex items-center justify-between">
        <Round label="One glass less" onClick={() => log(bump('water', -1))}>
          <Minus aria-hidden="true" className="size-4" />
        </Round>
        <Round label="Add a glass of water" strong onClick={() => log(bump('water', 1))}>
          <Plus aria-hidden="true" className="size-6" />
        </Round>
      </div>
    </Card>
  )
}

// The next few habits still open come first, so ticking one brings up another.
function Habits({ o, d, log, notify }: Day) {
  const has = (id: string) => d.habits?.includes(id) ?? false
  const rows = [...o.habits].sort((a, b) => Number(has(a.id)) - Number(has(b.id)))
  const set = (id: string, on: boolean) =>
    log(x => ({ habits: on ? [...(x.habits ?? []).filter(i => i !== id), id] : x.habits?.filter(i => i !== id) }))
  return (
    <Card
      href="/orbit#orbit-habits"
      title="Habits"
      sub={rows.length ? `${rows.filter(h => has(h.id)).length} of ${rows.length}` : undefined}
      wide
    >
      {rows.length === 0 ? (
        <Empty Icon={Flower2} text="Pick a small thing to do every day." action="Add a habit" href="/orbit#orbit-habits" />
      ) : (
        <ul className="flex flex-1 flex-col justify-evenly">
          {rows.slice(0, HABITS_SHOWN).map(h => (
            <li key={h.id} className="flex min-w-0 items-center gap-3 pl-1">
              <Tick
                on={has(h.id)}
                label={`Done today: ${h.name}`}
                onToggle={() => {
                  const on = !has(h.id)
                  set(h.id, on)
                  if (on) notify(`Done: ${h.name}`, () => set(h.id, false))
                }}
              />
              <span translate="no" className={`truncate font-medium ${has(h.id) ? 'opacity-60' : ''}`}>
                {h.name}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// Your place this week and who is just ahead, or the way in.
function Race() {
  const { saveNow } = useOrby()
  const board = useBoard()
  useEffect(() => {
    void saveNow()
      .then(() => callBoard())
      .catch(() => null) // offline: the last answer, or the way in, is shown
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open; saveNow is a new function on every change
  }, [])
  const rows = [...(board?.board ?? [])].sort((a, b) => a.weekRank - b.weekRank)
  const me = rows.find(r => r.me)
  const ahead = me && rows.filter(r => r.weekRank < me.weekRank).at(-1)
  const top = rows.slice(0, 3)
  return (
    <Card href="/leaderboard" title="Leaderboard" sub={me ? 'This week' : undefined} wide tone="bg-hero text-on-hero">
      {me ? (
        <>
          <div className="flex min-h-0 flex-1 items-end justify-between gap-4">
            <p>
              <span className="block text-5xl font-extrabold tracking-tighter tabular-nums">#{me.weekRank}</span>
              <span className="text-sm opacity-80">
                {me.week} {me.week === 1 ? 'point' : 'points'}
              </span>
            </p>
            <ol aria-label="Top three this week" className="flex h-full max-h-24 items-end gap-1.5">
              {top.map((r, i) => (
                <li
                  key={r.weekRank}
                  className={`grid w-9 justify-center rounded-t-xl pt-1.5 text-xs font-bold text-on-pastel ${['order-2 h-full bg-pastel-3', 'order-1 h-3/4 bg-pastel-2', 'order-3 h-1/2 bg-pastel-1'][i]}`}
                >
                  <span aria-hidden="true">{initials(r.name)}</span>
                  <span className="sr-only">
                    {r.weekRank}. {r.me ? 'You' : r.name}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <p className="truncate text-sm">
            {ahead ? (
              <>
                <strong>{ahead.week - me.week + 1} more</strong> to pass <span translate="no">{ahead.name}</span>
              </>
            ) : rows.length > 1 ? (
              'You’re in front. Keep it.'
            ) : (
              'You’re the first one here.'
            )}
          </p>
        </>
      ) : (
        <Empty
          Icon={Trophy}
          text="Earn points for what you finish and race others each week."
          action={board ? 'Join the race' : 'See the race'}
          href="/leaderboard"
        />
      )}
    </Card>
  )
}

function Sleep({ o, d, today, log }: Day) {
  const nights = Array.from({ length: 7 }, (_, i) => o.days[isoOf(addDays(today, i - 6))]?.sleep ?? 0)
  const top = Math.max(SLEEP_GOAL, ...nights)
  return (
    <Card href="/orbit#orbit-sleep" title="Sleep">
      <p className="flex items-baseline text-5xl font-extrabold tracking-tighter" aria-live="polite">
        <Roll value={hours(d.sleep ?? 0)} />
        <span className="text-xl font-semibold text-muted">h</span>
      </p>
      <div aria-hidden="true" className="flex h-8 items-end gap-1">
        {nights.map((n, i) => (
          <span
            key={i}
            className={`grow-bar flex-1 rounded-sm ${i === 6 ? 'bg-pastel-3' : 'bg-pastel-2'}`}
            style={{ height: `${Math.max(8, (n / top) * 100)}%` }}
          />
        ))}
      </div>
      <div className="flex justify-between">
        <Round label="Half an hour less" onClick={() => log(bump('sleep', -0.5))}>
          <Minus aria-hidden="true" className="size-4" />
        </Round>
        {/* The first tap starts from a usual night rather than from nothing. */}
        <Round label="Half an hour more" onClick={() => log(x => bump('sleep', x.sleep ? 0.5 : 7)(x))}>
          <Plus aria-hidden="true" className="size-4" />
        </Round>
      </div>
    </Card>
  )
}

function Move({ d, log }: Day) {
  const n = d.move ?? 0
  return (
    <Card href="/orbit#orbit-move" title="Movement" tone="bg-pastel-1 text-on-pastel">
      <div className="grid place-items-center" aria-live="polite">
        <Ring value={(n / MOVE_GOAL) * 100} size="size-20">
          <span className="text-center leading-none">
            <span className="block text-xl font-extrabold">
              <Roll value={n} />
            </span>
            <span className="text-xs font-medium opacity-75">min</span>
          </span>
        </Ring>
      </div>
      <div className="flex justify-between">
        <Round label="Take off 5 minutes" onClick={() => log(bump('move', -5))}>
          <Minus aria-hidden="true" className="size-4" />
        </Round>
        <Round label="Add 5 minutes" onClick={() => log(bump('move', 5))}>
          +5
        </Round>
      </div>
    </Card>
  )
}

function CheckIn({ d, log }: Day) {
  const rows = [
    { key: 'mood', label: 'Mood', names: MOODS },
    { key: 'energy', label: 'Energy', names: ENERGY },
  ] as const
  return (
    <Card href="/orbit#orbit-check" title="Check-in" wide>
      {rows.map(r => (
        <div key={r.key} role="group" aria-label={r.label}>
          <p className="mb-1 text-xs font-medium text-muted">
            {r.label}
            {d[r.key] && <span className="text-text"> · {r.names[d[r.key]! - 1]}</span>}
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {r.names.map((name, i) => {
              const on = d[r.key] === i + 1
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={on}
                  onClick={() => log(() => ({ [r.key]: on ? undefined : i + 1 }))}
                  className={`flex h-11 items-center justify-center gap-0.5 rounded-xl transition-colors ${focusRing} ${on ? 'bg-pastel-3 text-on-pastel' : 'bg-surface-2 text-text'}`}
                >
                  {[1, 2, 3, 4, 5].map(b => (
                    <span
                      key={b}
                      aria-hidden="true"
                      className={`w-1 rounded-full bg-current ${b <= i + 1 ? '' : 'opacity-25'}`}
                      style={{ height: 4 + b * 3 }}
                    />
                  ))}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </Card>
  )
}

function TopThree({ d, log }: Day) {
  const top = TOP.map((_, i) => d.top?.[i] ?? { text: '', done: false })
  return (
    <Card href="/orbit#orbit-top" title="Top 3" sub={`${top.filter(t => t.text && t.done).length} of 3`} wide>
      <ol className="flex flex-1 flex-col justify-evenly">
        {top.map((t, i) => (
          <li key={i} className="flex min-w-0 items-center gap-3 pl-1">
            <Tick
              on={t.done && Boolean(t.text)}
              label={`Done: ${t.text || TOP[i]}`}
              onToggle={() => t.text && log(setTop(i, { done: !t.done }))}
            />
            <Field
              label={TOP[i]}
              value={t.text}
              placeholder={TOP[i]}
              onSave={text => log(setTop(i, { text, done: false }))}
              className={`h-10 flex-1 border-b border-border text-base font-medium focus:border-text ${t.done && t.text ? 'line-through opacity-60' : ''}`}
            />
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Reading({ o, d }: Day) {
  const book = shelfOf(o).find(b => !b.done)
  return (
    <Card
      href="/orbit#orbit-read"
      title="Reading"
      sub={book ? `${d.pages ?? 0} of ${PAGES_GOAL} pages` : undefined}
      wide
      tone="bg-pastel-4 text-on-pastel"
    >
      {book ? (
        <Link href="/orbit#orbit-read" className={`flex flex-1 flex-col justify-end gap-3 rounded-xl ${focusRing}`}>
          <BookOpen aria-hidden="true" className="size-7 opacity-80" />
          <span translate="no" className="line-clamp-2 text-lg leading-snug font-semibold wrap-break-word">
            {book.title}
          </span>
          <span className="flex items-center gap-3 text-sm font-medium">
            <span className="h-2 flex-1 overflow-hidden rounded-pill bg-current/15">
              <span
                className="block h-full rounded-pill bg-current"
                style={{ width: `${book.pages ? (book.at / book.pages) * 100 : 0}%` }}
              />
            </span>
            Page {book.at}
          </span>
        </Link>
      ) : (
        <Empty Icon={BookOpen} text="Keep your place and see when you’ll finish." action="Add a book" href="/orbit#orbit-read" />
      )}
    </Card>
  )
}

function OneLine({ d, log }: Day) {
  return (
    <Card href="/orbit#orbit-line" title="One line a day" wide>
      <textarea
        key={d.line ?? ''}
        defaultValue={d.line}
        maxLength={LINE_MAX}
        aria-label="What is worth remembering about today?"
        placeholder="What is worth remembering about today?"
        onBlur={e => {
          const line = e.target.value.trim()
          if (line !== (d.line ?? '')) log(() => ({ line: line || undefined }))
        }}
        className={`block w-full flex-1 resize-none rounded-2xl bg-surface-2 p-3 text-base text-text placeholder:text-muted ${focusRing}`}
      />
    </Card>
  )
}

const REST: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: '/orbit#orbit-breathe', label: 'Breathe', Icon: Wind },
  { href: '/orbit#orbit-ahead', label: 'Countdowns', Icon: Hourglass },
  { href: '/orbit#orbit-vision', label: 'Vision board', Icon: Images },
  { href: '/orbit#orbit-wheel', label: 'Life wheel', Icon: Compass },
  { href: '/orbit#orbit-year', label: 'Your year', Icon: CalendarHeart },
  { href: '/play', label: 'Trail puzzle', Icon: Puzzle },
]
function More() {
  return (
    <Card href="/orbit" title="More" wide>
      <ul className="grid flex-1 grid-cols-3 gap-1.5">
        {REST.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className={`flex size-full flex-col items-center justify-center gap-1.5 rounded-xl bg-surface-2 px-1 text-center text-[0.6875rem] leading-tight font-semibold transition-colors hover:bg-border ${focusRing}`}
            >
              <Icon aria-hidden="true" className="size-5" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Empty({ Icon, text, action, href }: { Icon: LucideIcon; text: string; action: string; href: string }) {
  return (
    <>
      <p className="flex flex-1 flex-col justify-center gap-2 text-sm">
        <Icon aria-hidden="true" className="size-7 opacity-80" />
        {text}
      </p>
      <Link
        href={href}
        className={`grid min-h-11 place-items-center rounded-pill bg-current/10 text-sm font-semibold transition-colors hover:bg-current/20 ${focusRing}`}
      >
        {action}
      </Link>
    </>
  )
}
