'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarHeart,
  ChevronLeft,
  ChevronRight,
  Compass,
  Droplet,
  Flower2,
  HeartPulse,
  Hourglass,
  Images,
  LayoutGrid,
  ListChecks,
  Minus,
  Moon,
  PenLine,
  Plus,
  Puzzle,
  Sun,
  Trophy,
  Wind,
  type LucideIcon,
} from 'lucide-react'
import { Field, Round, Tick, useDay, type Day, type Notify } from '@/components/orbit-parts'
import { focusRing } from '@/components/plans-screens'
import { Roll } from '@/components/roll'
import { callBoard, useBoard } from '@/lib/board'
import {
  bump,
  dayParts,
  dayScore,
  dialSpot,
  ENERGY,
  LINE_MAX,
  MOODS,
  MOVE_GOAL,
  PAGES_GOAL,
  readTo,
  setTop,
  shelfOf,
  SLEEP_GOAL,
  TOP,
  WATER_GOAL,
} from '@/lib/orbit'
import { isoOf, itemsOn } from '@/lib/planner'
import { moduleOn } from '@/lib/sample-data'
import { useOrby } from '@/lib/store'
import { localNow } from '@/lib/tasks'

const HABITS_SHOWN = 3
const hours = (n: number) => String(Math.round(n * 10) / 10)
const TONE = ['', 'bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']
// One wave is 60 units long; the path runs past the disc so it can drift without showing an end.
const WAVE = `M-60 6${' q 15 -6 30 0 t 30 0'.repeat(5)} V 260 H -60 Z`
const SPIN_IN = 4 // how many places the ring turns while its icons fly out, when Home opens
const covered = () => document.querySelector(".splash[data-splash='show'], [data-locked]")

// Home's dial: everything there is to do today stands around a ring, each with how far along it is, and the one at
// the top is open in the middle, ready to use. It turns by swipe, drag, trackpad, the arrows or a tap on any icon.
// Turns are counted in places, so 2.5 is halfway between the third and the fourth.
export function OrbitDial({ now, today, notify }: { now: Date; today: Date; notify: Notify }) {
  const { state, saveNow } = useOrby()
  const day = useDay(today, notify)
  const { o, d } = day
  useEffect(() => {
    void saveNow()
      .then(() => callBoard())
      .catch(() => null) // offline: the last answer, or the way in, is shown
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open; saveNow is a new function on every change
  }, [])
  const ticked = o.habits.filter(h => d.habits?.includes(h.id)).length
  const tiles: { title: string; Icon: LucideIcon; tone: 1 | 2 | 3 | 4; done?: number; node: ReactNode }[] = [
    { title: 'Water', Icon: Droplet, tone: 2, done: (d.water ?? 0) / WATER_GOAL, node: <Water {...day} /> },
    { title: 'Habits', Icon: Flower2, tone: 1, done: ticked / (o.habits.length || 1), node: <Habits {...day} /> },
    { title: 'Ranking', Icon: Trophy, tone: 3, node: <Race /> },
    { title: 'Move', Icon: Activity, tone: 4, done: (d.move ?? 0) / MOVE_GOAL, node: <Move {...day} /> },
    {
      title: 'Check-in',
      Icon: HeartPulse,
      tone: 2,
      done: (Number(Boolean(d.mood)) + Number(Boolean(d.energy))) / 2,
      node: <CheckIn {...day} />,
    },
    { title: 'Reading', Icon: BookOpen, tone: 1, done: (d.pages ?? 0) / PAGES_GOAL, node: <Reading {...day} /> },
    {
      title: 'Top 3',
      Icon: ListChecks,
      tone: 3,
      done: (d.top?.filter(t => t.text && t.done).length ?? 0) / 3,
      node: <TopThree {...day} />,
    },
    { title: 'More', Icon: LayoutGrid, tone: 4, node: <More /> },
    { title: 'One line', Icon: PenLine, tone: 2, done: d.line ? 1 : 0, node: <OneLine {...day} /> },
    { title: 'Sleep', Icon: Moon, tone: 1, done: (d.sleep ?? 0) / SLEEP_GOAL, node: <Sleep {...day} /> },
    { title: 'Today', Icon: Sun, tone: 3, done: dayScore(state, isoOf(today)) / 100, node: <Score now={now} today={today} /> },
  ]
  const count = tiles.length
  const stage = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLUListElement>(null)
  const wheel = useRef({ at: -SPIN_IN, speed: 0, to: 0, frame: 0, open: false })
  const [front, setFront] = useState(0)

  const place = useCallback(() => {
    const w = wheel.current
    if (w.at >= 0) w.open = true
    ring.current?.style.setProperty('--out', String(w.open ? 1 : Math.max(0, 1 + w.at / SPIN_IN)))
    for (const [i, li] of ([...(ring.current?.children ?? [])] as HTMLElement[]).entries()) {
      const { x, y, near } = dialSpot(i, w.at, count)
      li.style.setProperty('--x', x.toFixed(4))
      li.style.setProperty('--y', y.toFixed(4))
      li.style.setProperty('--near', near.toFixed(3))
    }
    setFront(((Math.round(w.at) % count) + count) % count)
  }, [count])

  // A spring towards `to`; it carries on from the speed of the throw and stops itself once still.
  const run = useCallback(() => {
    const w = wheel.current
    cancelAnimationFrame(w.frame)
    let last = performance.now()
    const step = (t: number) => {
      for (let left = Math.min((t - last) / 1000, 0.05); left > 0; left -= 1 / 240) {
        const dt = Math.min(left, 1 / 240)
        w.speed += ((w.to - w.at) * 90 - w.speed * 15) * dt
        w.at += w.speed * dt
      }
      last = t
      const still = Math.abs(w.to - w.at) < 0.001 && Math.abs(w.speed) < 0.01
      if (still) Object.assign(w, { at: w.to, speed: 0 })
      place()
      if (!still) w.frame = requestAnimationFrame(step)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(w, { at: w.to, speed: 0 })
      place()
    } else w.frame = requestAnimationFrame(step)
  }, [place])
  const turnTo = (to: number) => {
    wheel.current.to = to
    run()
  }
  const turn = (by: number) => turnTo(Math.round(wheel.current.to) + by)
  // The short way round to a tile.
  const bring = (i: number) => {
    const { at } = wheel.current
    turnTo(Math.round(at) + ((((i - Math.round(at)) % count) + count + Math.floor(count / 2)) % count) - Math.floor(count / 2))
  }

  // Spun into place the first time it is on screen with the opening animation and the PIN screen out of the way.
  useEffect(() => {
    const w = wheel.current
    let wait: ReturnType<typeof setTimeout>
    const begin = () => {
      if (covered()) wait = setTimeout(begin, 120)
      else run()
    }
    place()
    const seen = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        seen.disconnect()
        wait = setTimeout(begin, 150)
      },
      { threshold: 0.3 },
    )
    seen.observe(stage.current!)
    return () => {
      seen.disconnect()
      clearTimeout(wait)
      cancelAnimationFrame(w.frame)
    }
  }, [place, run])

  // Dragging and the trackpad. Listeners are added by hand because the wheel one has to be able to stop the browser
  // from going back a page.
  useEffect(() => {
    const ul = stage.current!
    const w = wheel.current
    let start: { x: number; y: number; id: number } | null = null
    let last = { x: 0, y: 0, t: 0 }
    let dragged = false
    let rest: ReturnType<typeof setTimeout>
    // How many places a move from `a` to `b` turns the dial: by its angle on the ring, by its width across the middle.
    const turned = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const box = ul.getBoundingClientRect()
      const [cx, cy] = [box.left + box.width / 2, box.top + box.height / 2]
      if (Math.hypot(start!.x - cx, start!.y - cy) < box.height * 0.33) return (a.x - b.x) / (box.height * 0.42)
      const angle = Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx)
      return (Math.atan2(Math.sin(angle), Math.cos(angle)) / (2 * Math.PI)) * count
    }
    const down = (e: PointerEvent) => {
      dragged = false
      const field = (e.target as Element).closest('input, textarea')
      if (e.button === 0 && !(field && field === document.activeElement)) start = { x: e.clientX, y: e.clientY, id: e.pointerId }
    }
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return
      const to = { x: e.clientX, y: e.clientY, t: e.timeStamp }
      if (!dragged) {
        if (Math.hypot(to.x - start.x, to.y - start.y) < 8) return
        dragged = true
        ul.setPointerCapture(e.pointerId)
        cancelAnimationFrame(w.frame)
        Object.assign(w, { speed: 0, open: true })
        last = to
        return
      }
      const by = turned(last, to)
      if (to.t > last.t) w.speed = w.speed * 0.6 + (by / (to.t - last.t)) * 1000 * 0.4
      last = to
      w.at += by
      place()
    }
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return
      start = null
      if (!dragged) return
      if (e.timeStamp - last.t > 80) w.speed = 0 // held still before letting go
      w.speed = Math.max(-16, Math.min(16, w.speed))
      w.to = Math.round(w.at + w.speed * 0.14)
      run()
    }
    // A drag that ends over a button must not press it.
    const click = (e: MouseEvent) => {
      if (!dragged) return
      dragged = false
      e.preventDefault()
      e.stopPropagation()
    }
    const roll = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      cancelAnimationFrame(w.frame)
      Object.assign(w, { at: w.at + e.deltaX / 200, speed: 0, open: true })
      place()
      clearTimeout(rest)
      rest = setTimeout(() => {
        w.to = Math.round(w.at)
        run()
      }, 90)
    }
    const noDrag = (e: Event) => e.preventDefault() // links and pictures would otherwise lift off with the mouse
    ul.addEventListener('pointerdown', down)
    ul.addEventListener('pointermove', move)
    ul.addEventListener('pointerup', up)
    ul.addEventListener('pointercancel', up)
    ul.addEventListener('click', click, true)
    ul.addEventListener('dragstart', noDrag)
    ul.addEventListener('wheel', roll, { passive: false })
    return () => {
      clearTimeout(rest)
      ul.removeEventListener('pointerdown', down)
      ul.removeEventListener('pointermove', move)
      ul.removeEventListener('pointerup', up)
      ul.removeEventListener('pointercancel', up)
      ul.removeEventListener('click', click, true)
      ul.removeEventListener('dragstart', noDrag)
      ul.removeEventListener('wheel', roll)
    }
  }, [place, run, count])

  const arrow = `absolute bottom-0 grid size-11 place-items-center rounded-full bg-surface text-text transition-[background-color,scale] hover:bg-surface-2 active:scale-90 ${focusRing}`
  const open = tiles[front]
  return (
    <section aria-labelledby="dial-heading" className="flex min-w-0 flex-col gap-1">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id="dial-heading" className="text-lg font-semibold text-text">
          Your day
        </h2>
        <Link
          href="/orbit"
          className={`inline-flex min-h-11 items-center gap-1 rounded-pill px-2 text-sm font-medium text-muted hover:text-text ${focusRing}`}
        >
          Open Orbit
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="dial-box">
        <div ref={stage} data-own-touch className="dial">
          <ul ref={ring} aria-label="Things to do">
            {tiles.map(({ title, Icon, tone, done }, i) => (
              <li key={title} className="dial-spot">
                <button
                  type="button"
                  aria-current={i === front || undefined}
                  aria-label={done === undefined ? title : `${title}, ${Math.round(Math.min(done, 1) * 100)}% done`}
                  onClick={() => bring(i)}
                  className={`flex flex-col items-center gap-1 rounded-2xl text-text ${focusRing}`}
                >
                  <span className={`dial-icon text-on-pastel ${TONE[tone]}`}>
                    <Arc value={done ?? 0} width={7} className="-inset-1 text-text" />
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="dial-name">{title}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className={`dial-disc text-on-pastel ${TONE[open.tone]}`}>
            {open.done !== undefined && <Arc value={open.done} width={2.5} track className="-inset-1.5 text-text min-[360px]:-inset-2.5" />}
            <div key={open.title} role="group" aria-label={open.title} className="dial-open">
              {open.node}
            </div>
          </div>
          <button type="button" aria-label="Previous" onClick={() => turn(-1)} className={`${arrow} left-4 md:left-0`}>
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>
          <button type="button" aria-label="Next" onClick={() => turn(1)} className={`${arrow} right-4 md:right-0`}>
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
    </section>
  )
}

// A progress line round a disc, starting at the top.
function Arc({ value, width, track = false, className }: { value: number; width: number; track?: boolean; className: string }) {
  const circle = { cx: 50, cy: 50, r: 50 - width / 2, fill: 'none', stroke: 'currentColor', strokeWidth: width }
  return (
    <span aria-hidden="true" className={`pointer-events-none absolute ${className}`}>
      <svg viewBox="0 0 100 100" className="block size-full -rotate-90 overflow-visible">
        {track && <circle {...circle} strokeOpacity="0.1" />}
        <circle
          {...circle}
          strokeLinecap="round"
          pathLength={100}
          strokeDasharray="100"
          strokeDashoffset={100 - Math.min(value, 1) * 100}
          strokeOpacity={value > 0 ? 1 : 0}
          className="ring-fill"
        />
      </svg>
    </span>
  )
}

// What the middle shows: a title that opens the full version, the thing itself, and a line under it.
function Middle({ href, title, sub, children }: { href: string; title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <>
      <Link href={href} className={`inline-flex min-h-8 items-center gap-0.5 rounded-pill px-2 text-sm font-semibold ${focusRing}`}>
        <h3>{title}</h3>
        <ChevronRight aria-hidden="true" className="size-4 opacity-60" />
      </Link>
      {children}
      {sub && <p className="w-3/5 truncate text-center text-xs font-medium opacity-75">{sub}</p>}
    </>
  )
}

// A big number with a button either side of the line below it.
function Count({ value, unit, children }: { value: string | number; unit: string; children: ReactNode }) {
  return (
    <>
      <p className="flex items-baseline dial-number font-extrabold tracking-tighter" aria-live="polite">
        <Roll value={value} />
        <span className="ml-1 text-lg font-semibold tracking-normal opacity-70">{unit}</span>
      </p>
      <div className="flex items-center gap-3">{children}</div>
    </>
  )
}

// How much of the day is done, the first thing left and what is next on the clock.
function Score({ now, today }: { now: Date; today: Date }) {
  const { state } = useOrby()
  const iso = isoOf(today)
  const left = dayParts(state, iso).filter(p => p.value < 1)
  const next = moduleOn(state.modules, 'planner')
    ? itemsOn(state, today).find(i => i.start && i.start >= localNow(now).slice(11, 16) && !i.done)
    : undefined
  return (
    <Middle
      href="/orbit"
      title="Today"
      sub={
        next && (
          <>
            {next.start} · <span translate="no">{next.title}</span>
          </>
        )
      }
    >
      <p className="flex items-baseline dial-number font-extrabold tracking-tighter">
        <Roll value={dayScore(state, iso)} />
        <span className="ml-1 text-lg font-semibold tracking-normal opacity-70">%</span>
      </p>
      <p className="text-center text-sm">
        {left.length ? 'Do next' : 'All done'}
        <span className="block text-lg leading-tight font-semibold">{left[0]?.label ?? 'Rest up'}</span>
      </p>
    </Middle>
  )
}

// The middle is the glass: it fills with every one you drink.
function Water({ d, log }: Day) {
  const n = d.water ?? 0
  return (
    <Middle href="/orbit#orbit-water" title="Water" sub={n >= WATER_GOAL ? 'All in' : `${WATER_GOAL - n} to go`}>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-full">
        <svg
          viewBox="0 0 120 120"
          className="water-level absolute inset-0 size-full overflow-visible"
          style={{ transform: `translateY(${n ? 96 - Math.min(n / WATER_GOAL, 1) * 92 : 106}%)` }}
        >
          <path
            d={WAVE}
            className="water-wave fill-current opacity-10"
            style={{ animationDuration: '7s', animationDirection: 'reverse' }}
          />
          <path d={WAVE} className="water-wave fill-current opacity-15" />
        </svg>
      </span>
      <Count value={n} unit={`/${WATER_GOAL}`}>
        <Round label="One glass less" onClick={() => log(bump('water', -1))}>
          <Minus aria-hidden="true" className="size-4" />
        </Round>
        <Round label="Add a glass of water" strong onClick={() => log(bump('water', 1))}>
          <Plus aria-hidden="true" className="size-6" />
        </Round>
      </Count>
    </Middle>
  )
}

// The next few habits still open come first, so ticking one brings up another.
function Habits({ o, d, log, notify }: Day) {
  const has = (id: string) => d.habits?.includes(id) ?? false
  const rows = [...o.habits].sort((a, b) => Number(has(a.id)) - Number(has(b.id)))
  const set = (id: string, on: boolean) =>
    log(x => ({ habits: on ? [...(x.habits ?? []).filter(i => i !== id), id] : x.habits?.filter(i => i !== id) }))
  if (rows.length === 0)
    return <Empty title="Habits" text="Pick a small thing to do every day." action="Add a habit" href="/orbit#orbit-habits" />
  return (
    <Middle href="/orbit#orbit-habits" title="Habits" sub={`${rows.filter(h => has(h.id)).length} of ${rows.length} done`}>
      <ul className="flex w-4/5 flex-col gap-2.5">
        {rows.slice(0, HABITS_SHOWN).map(h => (
          <li key={h.id} className="flex min-w-0 items-center gap-3 pl-1">
            <Tick
              pastel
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
    </Middle>
  )
}

// Your place this week and who is just ahead, or the way in.
function Race() {
  const board = useBoard()
  const rows = [...(board?.board ?? [])].sort((a, b) => a.weekRank - b.weekRank)
  const me = rows.find(r => r.me)
  if (!me)
    return (
      <Empty
        title="Leaderboard"
        text="Earn points for what you finish and race others each week."
        action={board ? 'Join the race' : 'See the race'}
        href="/leaderboard"
      />
    )
  const ahead = rows.filter(r => r.weekRank < me.weekRank).at(-1)
  return (
    <Middle href="/leaderboard" title="Leaderboard" sub={`${me.week} ${me.week === 1 ? 'point' : 'points'} this week`}>
      <p className="dial-number dial-rank font-extrabold tracking-tighter tabular-nums">#{me.weekRank}</p>
      <p className="w-4/5 text-center text-sm leading-snug">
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
    </Middle>
  )
}

function Sleep({ d, log }: Day) {
  return (
    <Middle href="/orbit#orbit-sleep" title="Sleep" sub="last night">
      <Count value={hours(d.sleep ?? 0)} unit="h">
        <Round label="Half an hour less" onClick={() => log(bump('sleep', -0.5))}>
          <Minus aria-hidden="true" className="size-4" />
        </Round>
        {/* The first tap starts from a usual night rather than from nothing. */}
        <Round label="Half an hour more" strong onClick={() => log(x => bump('sleep', x.sleep ? 0.5 : 7)(x))}>
          <Plus aria-hidden="true" className="size-6" />
        </Round>
      </Count>
    </Middle>
  )
}

function Move({ d, log }: Day) {
  return (
    <Middle href="/orbit#orbit-move" title="Movement" sub={`of ${MOVE_GOAL} min`}>
      <Count value={d.move ?? 0} unit="min">
        <Round label="Take off 5 minutes" onClick={() => log(bump('move', -5))}>
          <Minus aria-hidden="true" className="size-4" />
        </Round>
        <Round label="Add 5 minutes" strong onClick={() => log(bump('move', 5))}>
          +5
        </Round>
      </Count>
    </Middle>
  )
}

function CheckIn({ d, log }: Day) {
  const rows = [
    { key: 'mood', label: 'Mood', names: MOODS },
    { key: 'energy', label: 'Energy', names: ENERGY },
  ] as const
  return (
    <Middle href="/orbit#orbit-check" title="Check-in">
      {rows.map(r => (
        <div key={r.key} role="group" aria-label={r.label} className="w-[72%]">
          <p className="mb-1 text-center text-xs font-medium">
            {r.label}
            {d[r.key] && <strong> · {r.names[d[r.key]! - 1]}</strong>}
          </p>
          <div className="grid grid-cols-5 gap-1">
            {r.names.map((name, i) => {
              const on = d[r.key] === i + 1
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  aria-pressed={on}
                  onClick={() => log(() => ({ [r.key]: on ? undefined : i + 1 }))}
                  className={`flex h-8 items-center justify-center gap-0.5 md:h-9 rounded-xl transition-[background-color,color,scale] active:scale-90 ${focusRing} ${on ? 'bg-text text-bg' : 'bg-current/8'}`}
                >
                  {[1, 2, 3, 4, 5].map(b => (
                    <span
                      key={b}
                      aria-hidden="true"
                      className={`w-[3px] rounded-full bg-current ${b <= i + 1 ? '' : 'opacity-25'}`}
                      style={{ height: 4 + b * 3 }}
                    />
                  ))}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </Middle>
  )
}

function TopThree({ d, log }: Day) {
  const top = TOP.map((_, i) => d.top?.[i] ?? { text: '', done: false })
  return (
    <Middle href="/orbit#orbit-top" title="Top 3" sub={`${top.filter(t => t.text && t.done).length} of 3 done`}>
      <ol className="flex w-4/5 flex-col">
        {top.map((t, i) => (
          <li key={i} className="flex min-w-0 items-center gap-3 pl-1">
            <Tick
              pastel
              on={t.done && Boolean(t.text)}
              label={`Done: ${t.text || TOP[i]}`}
              onToggle={() => t.text && log(setTop(i, { done: !t.done }))}
            />
            <Field
              label={TOP[i]}
              value={t.text}
              placeholder={TOP[i]}
              onSave={text => log(setTop(i, { text, done: false }))}
              className={`h-10 flex-1 border-b border-current/20 text-base font-medium placeholder:text-on-pastel/65 focus:border-current ${t.done && t.text ? 'line-through opacity-60' : ''}`}
            />
          </li>
        ))}
      </ol>
    </Middle>
  )
}

function Reading({ o, iso, change }: Day) {
  const book = shelfOf(o).find(b => !b.done)
  if (!book)
    return <Empty title="Reading" text="Keep your place and see when you’ll finish." action="Add a book" href="/orbit#orbit-read" />
  // From the page as it is when the tap lands, so quick taps all count.
  const turnPages = (by: number) => change(x => readTo(x, book.id, (shelfOf(x).find(b => b.id === book.id)?.at ?? 0) + by, iso))
  return (
    <Middle href="/orbit#orbit-read" title="Reading">
      <p translate="no" className="w-3/4 truncate text-center text-sm font-medium">
        {book.title}
      </p>
      <Count value={book.at} unit={book.pages ? `/${book.pages}` : 'pages'}>
        <Round label="Back 5 pages" onClick={() => turnPages(-5)}>
          <Minus aria-hidden="true" className="size-4" />
        </Round>
        <Round label="Read 5 more pages" strong onClick={() => turnPages(5)}>
          +5
        </Round>
      </Count>
    </Middle>
  )
}

function OneLine({ d, log }: Day) {
  return (
    <Middle href="/orbit#orbit-line" title="One line a day">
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
        className={`block h-2/5 w-3/4 resize-none rounded-2xl bg-current/8 p-3 text-base placeholder:text-on-pastel/65 ${focusRing}`}
      />
    </Middle>
  )
}

const REST: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: '/orbit#orbit-breathe', label: 'Breathe', Icon: Wind },
  { href: '/orbit#orbit-ahead', label: 'Countdowns', Icon: Hourglass },
  { href: '/orbit#orbit-vision', label: 'Vision', Icon: Images },
  { href: '/orbit#orbit-wheel', label: 'Life wheel', Icon: Compass },
  { href: '/orbit#orbit-year', label: 'Your year', Icon: CalendarHeart },
  { href: '/play', label: 'Trail', Icon: Puzzle },
]
function More() {
  const trail = moduleOn(useOrby().state.modules, 'trail')
  return (
    <Middle href="/orbit" title="More in Orbit">
      <ul className="grid w-4/5 grid-cols-3">
        {REST.filter(r => trail || r.href !== '/play').map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              className={`flex h-14 flex-col items-center justify-center gap-1 rounded-xl text-center text-[0.625rem] leading-tight min-[360px]:text-[0.6875rem] font-semibold transition-colors hover:bg-current/8 ${focusRing}`}
            >
              <Icon aria-hidden="true" className="size-5" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </Middle>
  )
}

function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`inline-flex min-h-11 items-center rounded-pill bg-text px-4 text-sm font-semibold text-bg transition-transform active:scale-95 ${focusRing}`}
    >
      {children}
    </Link>
  )
}

function Empty({ title, text, action, href }: { title: string; text: string; action: string; href: string }) {
  return (
    <Middle href={href} title={title}>
      <p className="w-3/4 text-center text-sm">{text}</p>
      <Go href={href}>{action}</Go>
    </Middle>
  )
}
