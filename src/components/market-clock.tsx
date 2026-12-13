'use client'

import { useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from 'react'
import { MARKETS, istDay, minutesOfDay, sessions, status, timeLabel, untilLabel, whenLabel, type MarketId } from '@/lib/markets'

// Today on Indian time as one 24-hour bar: when the Indian and US markets trade, a "now" line moving through it, and
// what is open at any moment you point at, drag across or step through with the arrow keys. Shown on Home and
// Investments.

const TICK_MS = 15_000
const DAY_MIN = 1440
const STEP_MIN = 15

// The clock, read without a server/client mismatch: the server renders a placeholder.
const subscribe = (cb: () => void) => {
  const id = setInterval(cb, TICK_MS)
  return () => clearInterval(id)
}
const readClock = () => Math.floor(Date.now() / TICK_MS) * TICK_MS
const noClock = () => null

const TONE: Record<MarketId, { bar: string; text: string }> = {
  nse: { bar: 'bg-pastel-3 in-[.theme-market]:bg-accent', text: 'text-on-pastel in-[.theme-market]:text-on-accent' },
  us: { bar: 'bg-pastel-2', text: 'text-on-pastel' },
}

const pct = (min: number) => `${(min / DAY_MIN) * 100}%`
const TICKS = [
  { at: 0, label: '12 am' },
  { at: 360, label: '6 am' },
  { at: 720, label: '12 pm' },
  { at: 1080, label: '6 pm' },
  { at: 1440, label: '12 am' },
]
const KEY_STEP: Record<string, number> = { ArrowRight: STEP_MIN, ArrowUp: STEP_MIN, ArrowLeft: -STEP_MIN, ArrowDown: -STEP_MIN }

export function MarketClock() {
  const now = useSyncExternalStore(subscribe, readClock, noClock)
  const [scrub, setScrub] = useState<number | null>(null) // minute of the day being pointed at
  const [focus, setFocus] = useState<MarketId | null>(null)

  if (now === null) return <section aria-hidden="true" className="h-64 rounded-card bg-surface" />

  const day = istDay(now)
  const nowMin = minutesOfDay(now)
  const bars = sessions(day.start, day.end).map(s => ({
    market: s.market,
    from: Math.max(0, (s.start - day.start) / 60_000),
    to: Math.min(DAY_MIN, (s.end - day.start) / 60_000),
  }))
  const describe = (min: number) => {
    const open = bars.filter(b => b.from <= min && min < b.to).map(b => b.market)
    const what = open.length === 0 ? 'Both closed' : open.length === 2 ? 'Both open' : `${MARKETS.find(m => m.id === open[0])!.short} open`
    return `${timeLabel(day.start + min * 60_000)} · ${what}`
  }
  const shown = scrub ?? nowMin

  function pointAt(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    setScrub(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (DAY_MIN - 1)))
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const from = scrub ?? nowMin
    let next: number | null
    if (e.key in KEY_STEP) next = from + KEY_STEP[e.key]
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
        <h2 id="markets-heading" className="text-base font-semibold text-text">
          Market hours
        </h2>
        <p className="text-xs font-medium text-muted tabular-nums">{timeLabel(now)} IST</p>
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2.5">
        {MARKETS.map(m => {
          const st = status(m.id, now)
          const on = focus === m.id
          return (
            <li key={m.id} className="min-w-0">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setFocus(on ? null : m.id)}
                onPointerEnter={e => e.pointerType === 'mouse' && setFocus(m.id)}
                onPointerLeave={e => e.pointerType === 'mouse' && setFocus(null)}
                className={`flex size-full min-w-0 flex-col items-start gap-1 rounded-2xl p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  on ? 'bg-surface-2 ring-1 ring-text/15' : 'bg-surface-2/50 hover:bg-surface-2'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-text">
                  <span className="relative flex size-2.5">
                    {st.open && <span className={`absolute inset-0 animate-ping rounded-full opacity-70 ${TONE[m.id].bar}`} />}
                    <span className={`relative size-2.5 rounded-full ${st.open ? TONE[m.id].bar : 'bg-muted/40'}`} />
                  </span>
                  {m.name}
                </span>
                <span className="text-sm font-semibold text-text tabular-nums">
                  {st.open ? `Open · ${untilLabel(st.at - now)} left` : `Opens in ${untilLabel(st.at - now)}`}
                </span>
                <span className="text-xs text-muted">{st.open ? `Closes ${timeLabel(st.at)}` : `At ${whenLabel(st.at, now)}`}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="relative mt-10">
        {/* What is happening at the moment pointed at, or now. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-8 z-10 -translate-x-1/2 rounded-pill bg-text px-2.5 py-1 text-[0.6875rem] font-semibold whitespace-nowrap text-bg tabular-nums shadow-sm transition-[left] duration-150 ease-out"
          style={{ left: `clamp(3.75rem, ${pct(shown)}, calc(100% - 3.75rem))` }}
        >
          {scrub === null ? `Now · ${timeLabel(now)}` : describe(scrub)}
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Market hours today, Indian time"
          aria-valuemin={0}
          aria-valuemax={DAY_MIN - 1}
          aria-valuenow={shown}
          aria-valuetext={describe(shown)}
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
          className="relative h-12 cursor-crosshair touch-pan-y overflow-hidden rounded-2xl bg-surface-2 select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} aria-hidden="true" className="absolute inset-y-0 w-px bg-text/5" style={{ left: pct((i + 1) * 180) }} />
          ))}

          {bars.map((b, i) => (
            <span
              key={`${b.market}-${b.from}`}
              aria-hidden="true"
              className={`market-grow absolute inset-y-1.5 flex items-center overflow-hidden rounded-xl px-2 text-[0.6875rem] font-bold transition-opacity duration-300 ${TONE[b.market].bar} ${TONE[b.market].text} ${
                focus && focus !== b.market ? 'opacity-20' : ''
              }`}
              style={{ left: pct(b.from), width: pct(b.to - b.from), animationDelay: `${i * 90}ms` }}
            >
              {b.to - b.from >= 150 && MARKETS.find(m => m.id === b.market)!.short}
            </span>
          ))}

          {/* What has already gone by today is dimmed. */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 bg-surface/55" style={{ width: pct(nowMin) }} />

          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-text"
            style={{ left: pct(nowMin) }}
          />

          {scrub !== null && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-px -translate-x-1/2 bg-text/60"
              style={{ left: pct(scrub) }}
            />
          )}
        </div>

        <div aria-hidden="true" className="relative mt-1.5 h-4 text-[0.625rem] font-medium whitespace-nowrap text-muted">
          {TICKS.map((t, i) => (
            <span
              key={i}
              className={`absolute ${i === 0 ? '' : i === TICKS.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: pct(t.at) }}
            >
              {t.label}
            </span>
          ))}
        </div>
      </div>

      <p className="mt-2 text-xs text-muted">Indian time. Point at or drag along the bar to see what’s open. Holidays aren’t marked.</p>
    </section>
  )
}
