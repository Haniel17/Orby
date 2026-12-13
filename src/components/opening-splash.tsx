'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { ARCS, MOON, MOON_R, RING_WIDTH } from '@/components/mark'
import { useOrbyOptional } from '@/lib/store'

const MIN_FROM_LOAD_MS = 1000 // a fast load still gets the whole intro: arcs sweep in, the moon lands, the name settles
const MIN_ON_SCREEN_MS = 500 // a slow load still shows the mark before it leaves, never a blink
const GROWW_WAIT_MS = 2000 // from page load: Groww holdings get this long to arrive, so the numbers don't change after
const LEAVE_MS = 700 // matches the leave animations in globals.css (.splash[data-splash='leave'])

// Each moving part is its own full-size layer on the same 100×100 box, so every move is a transform or a fade the
// browser runs off the main thread: smooth even while the app is being built underneath.
const layer = 'absolute inset-0 size-full'

// Covers the app from the first paint of every full load (it is in the server HTML, so the intro starts before any
// script runs), until the data is ready and the intro has played. Then the mark opens up into the app (globals.css).
export function OpeningSplash() {
  const api = useOrbyOptional()
  const loaded = api !== null
  const settled = loaded && api.groww.status !== 'loading'
  const [phase, setPhase] = useState<'show' | 'leave' | 'gone'>('show')
  const [mountedAt] = useState(() => (typeof performance === 'undefined' ? 0 : performance.now()))

  useEffect(() => {
    if (!loaded || phase !== 'show') return
    // performance.now() counts from the start of the page load.
    const now = performance.now()
    const intro = Math.max(0, MIN_FROM_LOAD_MS - now, mountedAt + MIN_ON_SCREEN_MS - now)
    const wait = settled ? intro : Math.max(intro, GROWW_WAIT_MS - now)
    const leave = setTimeout(() => setPhase('leave'), wait)
    return () => clearTimeout(leave)
  }, [loaded, settled, phase, mountedAt])

  useEffect(() => {
    if (phase !== 'leave') return
    // A timer rather than animationend, which never fires when reduced motion turns animations off.
    const gone = setTimeout(() => setPhase('gone'), LEAVE_MS)
    return () => clearTimeout(gone)
  }, [phase])

  if (phase === 'gone') return null
  return (
    <div aria-hidden="true" data-splash={phase} className="splash fixed inset-0 z-[100] grid place-items-center overflow-hidden">
      <div className="splash-backdrop absolute inset-0 bg-bg" />
      <div className="relative flex flex-col items-center gap-6">
        <div className="splash-mark relative size-28">
          <div className="splash-breathe relative size-full">
            <svg viewBox="0 0 100 100" className={layer}>
              <rect width="100" height="100" rx="27" fill="var(--mark-tile)" />
            </svg>
            {ARCS.map((a, i) => (
              <svg key={a.color} viewBox="0 0 100 100" className={`splash-arc ${layer}`} style={{ '--i': i } as CSSProperties}>
                <path d={a.d} fill="none" stroke={a.color} strokeWidth={RING_WIDTH} strokeLinecap="round" />
              </svg>
            ))}
            <svg viewBox="0 0 100 100" className={`splash-moon ${layer}`}>
              <circle cx={MOON.cx} cy={MOON.cy} r={MOON_R} fill="#f6f1e5" />
            </svg>
          </div>
        </div>
        <span className="splash-word text-3xl font-bold tracking-tight text-text">Orby</span>
      </div>
    </div>
  )
}
