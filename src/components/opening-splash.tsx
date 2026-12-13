'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { Orb } from '@/components/orb'
import { useOrbyOptional } from '@/lib/store'

const MIN_FROM_LOAD_MS = 1400 // a fast load still gets the whole intro: orb rises, wordmark settles
const MIN_ON_SCREEN_MS = 900 // a slow load still shows the orb moving before it leaves, never a blink
const GROWW_WAIT_MS = 3000 // from page load: Groww holdings get this long to arrive, so the numbers don't change after
const LEAVE_MS = 1000 // matches the leave animations in globals.css (.splash[data-splash='leave'])

// Covers the app from the first paint of every full load (it is in the server HTML, with a still orb), until the
// data is ready and the intro has played. Then one continuous move into the app (globals.css, .splash).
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
  const leaving = phase === 'leave'
  // The ring of light sits on the orb's edge (radius 0.68 × 84px) and grows until it passes the screen's corners.
  const bloomTo = leaving ? (Math.hypot(window.innerWidth, window.innerHeight) / 2 + 80) / (0.68 * 84) : undefined
  return (
    <div
      aria-hidden="true"
      data-splash={phase}
      className="splash fixed inset-0 z-[100] overflow-hidden"
      style={bloomTo ? ({ '--bloom-to': bloomTo.toFixed(2) } as CSSProperties) : undefined}
    >
      <div className="splash-backdrop absolute inset-0 bg-[#020409]" />
      <div className="splash-halo-out absolute top-1/2 left-1/2 size-[30rem] -translate-1/2">
        <div className="splash-halo size-full rounded-full" />
      </div>
      <div className="splash-bloom absolute top-1/2 left-1/2 size-[168px] -translate-1/2 rounded-full" />
      <div className="absolute top-1/2 left-1/2 -translate-1/2">
        <div className="splash-orb">
          {/* As it opens, the orb's dark disc clears, so only its light spreads over the app. */}
          <Orb
            size={168}
            className={`shadow-[0_0_0_1px_rgba(56,189,248,0.22),0_0_90px_-8px_rgba(56,189,248,0.65)] transition-[background-color,box-shadow] duration-300 ${
              leaving ? 'bg-transparent! shadow-none!' : ''
            }`}
          />
        </div>
      </div>
      <p className="absolute top-[calc(50%+7.5rem)] left-1/2 -translate-x-1/2">
        <span className="splash-word block text-2xl font-bold tracking-tight text-white/90">Orby</span>
      </p>
    </div>
  )
}
