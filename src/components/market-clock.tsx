'use client'

import { useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
import { MARKETS, istDay, minutesOfDay, sessions, status, timeLabel, untilLabel, whenLabel, type MarketId } from '@/lib/markets'

// Market timings: today on Indian time, one track per market with its trading hours marked, dashed hour lines every
// four hours, and a blue "now" line running down through both tracks to a time pill on the axis. Drag along it (or use
// the arrow keys) to move the line and see what is open at any time; let go and it springs back to now. On Home and
// Investments.

const TICK_MS = 15_000
const DAY_MIN = 1440
const STEP_MIN = 15
const NOW = 'bg-[#4a7fe6]'
const NOW_TEXT = 'text-[#3f74e0] dark:text-[#8fb2ff] in-[.theme-market]:text-[#8fb2ff]'

// The clock, read without a server/client mismatch: the server renders a placeholder.
const subscribe = (cb: () => void) => {
  const id = setInterval(cb, TICK_MS)
  return () => clearInterval(id)
}
const readClock = () => Math.floor(Date.now() / TICK_MS) * TICK_MS
const noClock = () => null

const TONE: Record<MarketId, string> = { nse: 'bg-pastel-3 in-[.theme-market]:bg-accent', us: 'bg-pastel-2' }
const LABEL: Record<MarketId, string> = { nse: 'Indian stocks', us: 'US stocks' }
const GRID = [240, 480, 720, 960, 1200] // 4 am … 8 pm
const TICKS = [...GRID, DAY_MIN]
const KEY_STEP: Record<string, number> = { ArrowRight: STEP_MIN, ArrowUp: STEP_MIN, ArrowLeft: -STEP_MIN, ArrowDown: -STEP_MIN }
const dateFmt = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short' })

const pct = (min: number) => `${(min / DAY_MIN) * 100}%`
// A label centred on `min` that stays inside the card at either end.
const clampLeft = (min: number, half = '2rem') => `clamp(${half}, ${pct(min)}, calc(100% - ${half}))`
const upper = (t: string) => t.replace(/\b(am|pm)\b/g, x => x.toUpperCase())
const hourLabel = (min: number) => {
  const h = (min / 60) % 24
  return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
}

export function MarketClock() {
  const now = useSyncExternalStore(subscribe, readClock, noClock)
  const [scrub, setScrub] = useState<number | null>(null) // minute of the day being pointed at

  if (now === null) return <section aria-hidden="true" className="h-72 rounded-card bg-surface" />

  const day = istDay(now)
  const nowMin = minutesOfDay(now)
  const at = scrub ?? nowMin
  const bars = sessions(day.start, day.end).map(s => ({
    market: s.market,
    from: Math.max(0, (s.start - day.start) / 60_000),
    to: Math.min(DAY_MIN, (s.end - day.start) / 60_000),
  }))
  const openAt = (m: MarketId, min: number) => bars.some(b => b.market === m && b.from <= min && min < b.to)
  const atLabel = upper(timeLabel(day.start + at * 60_000))
  const describe = (min: number) => {
    const open = MARKETS.filter(m => openAt(m.id, min))
    const what = open.length === 0 ? 'both markets closed' : open.length === 2 ? 'both markets open' : `${LABEL[open[0].id]} open`
    return `${timeLabel(day.start + min * 60_000)}, ${what}`
  }

  function pointAt(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    setScrub(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (DAY_MIN - 1)))
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    let next: number | null
    if (e.key in KEY_STEP) next = at + KEY_STEP[e.key]
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = DAY_MIN - 1
    else if (e.key === 'Escape') next = null
    else return
    e.preventDefault()
    setScrub(next === null ? null : Math.min(DAY_MIN - 1, Math.max(0, next)))
  }

  return (
    <section aria-labelledby="markets-heading" className="min-w-0 rounded-card bg-surface p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="markets-heading" className="text-lg font-semibold text-text">
          Market timings
        </h2>
        <p className="text-sm text-muted">{dateFmt.format(now)}</p>
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label="Market timings today, Indian time"
        aria-valuemin={0}
        aria-valuemax={DAY_MIN - 1}
        aria-valuenow={at}
        aria-valuetext={describe(at)}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pointAt(e)
        }}
        onPointerMove={e => {
          if (e.pointerType === 'mouse' || e.buttons) pointAt(e)
        }}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') setScrub(null)
        }}
        onPointerCancel={() => setScrub(null)}
        onPointerLeave={e => {
          if (e.pointerType === 'mouse') setScrub(null)
        }}
        onKeyDown={onKey}
        onBlur={() => setScrub(null)}
        className="relative mt-5 cursor-ew-resize touch-pan-y rounded-xl select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
      >
        {/* Dashed hour lines behind everything. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bottom-9">
          {GRID.map(m => (
            <span key={m} className="absolute inset-y-0 border-l border-dashed border-text/12" style={{ left: pct(m) }} />
          ))}
        </div>

        {MARKETS.map(m => {
          const st = status(m.id, now)
          const live = scrub === null
          const open = live ? st.open : openAt(m.id, at)
          return (
            <div key={m.id} className="relative pt-4 pb-1 first:pt-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[0.6875rem] font-semibold tracking-[0.18em] text-muted uppercase">{LABEL[m.id]}</p>
                <p className={`text-xs font-medium tabular-nums ${open ? 'text-text' : 'text-muted'}`}>
                  {live
                    ? st.open
                      ? `Open · ${untilLabel(st.at - now)} left`
                      : `Opens ${upper(whenLabel(st.at, now))}`
                    : open
                      ? 'Open'
                      : 'Closed'}
                </p>
              </div>
              <div className="relative mt-2.5 h-1.5 rounded-full bg-surface-2">
                {bars
                  .filter(b => b.market === m.id)
                  .map(b => (
                    <span
                      key={b.from}
                      className={`market-grow absolute inset-y-[-1px] rounded-full ${TONE[m.id]} ${b.from <= nowMin && nowMin < b.to ? 'market-live' : ''}`}
                      style={{ left: pct(b.from), width: pct(b.to - b.from) }}
                    />
                  ))}
              </div>
              {/* Opening and closing times under each session (not at the ends of the day, where it runs off). */}
              <div aria-hidden="true" className="relative mt-2 h-4 text-xs whitespace-nowrap text-muted tabular-nums">
                {bars
                  .filter(b => b.market === m.id)
                  .flatMap(b => [
                    ...(b.from > 0 ? [{ min: b.from, key: `o${b.from}` }] : []),
                    ...(b.to < DAY_MIN ? [{ min: b.to, key: `c${b.to}` }] : []),
                  ])
                  .map(t => (
                    <span key={t.key} className="absolute -translate-x-1/2" style={{ left: clampLeft(t.min, '1.75rem') }}>
                      {upper(timeLabel(day.start + t.min * 60_000))}
                    </span>
                  ))}
              </div>
            </div>
          )
        })}

        {/* The time axis, with the pill for now (or the moment pointed at). */}
        <div aria-hidden="true" className="relative mt-3 h-7 text-xs whitespace-nowrap text-muted">
          {TICKS.filter(m => Math.abs(m - at) > 190).map(m => (
            <span
              key={m}
              className={`absolute top-1.5 ${m === DAY_MIN ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: pct(m) }}
            >
              {hourLabel(m)}
            </span>
          ))}
          <span
            className={`absolute top-0 -translate-x-1/2 rounded-md bg-[#4a7fe6]/15 px-2 py-1 font-semibold tabular-nums ${NOW_TEXT}`}
            style={{ left: clampLeft(at, '2.25rem') }}
          >
            {atLabel}
          </span>
        </div>

        {/* The now line, from the top of the first track down to the pill. */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-0 bottom-7 w-px -translate-x-1/2 ${NOW}`}
          style={{ left: pct(at) }}
        >
          <span className={`absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full ${NOW}`} />
        </span>
      </div>

      <p className="mt-3 text-xs text-muted">Indian time. Drag across to see any hour. Holidays aren’t marked.</p>
    </section>
  )
}
