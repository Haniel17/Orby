'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { FOLD_SHIFT, FoldGradient, RIBBONS, VIEWBOX } from '@/components/mark'
import { useOrbyOptional } from '@/lib/store'

const MIN_FROM_LOAD_MS = 1050 // a fast load still gets the whole intro: ribbons pour in, the sphere turns, the name settles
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
        <div className="splash-mark relative size-32 text-text">
          <div className="splash-breathe size-full">
            {/* The sphere's round clip; the ribbons pour in through it from above and below in turn. */}
            <div className="splash-sphere relative isolate size-full overflow-hidden rounded-full">
              {RIBBONS.map((d, i) => (
                <svg
                  key={i}
                  viewBox={VIEWBOX}
                  className={`splash-ribbon ${layer}`}
                  style={{ '--i': i, '--dir': i % 2 ? 1 : -1 } as CSSProperties}
                >
                  <defs>
                    <FoldGradient id={`splash-fold-${i}`} />
                  </defs>
                  <path d={d} transform={FOLD_SHIFT} fill={`url(#splash-fold-${i})`} />
                  <path d={d} fill="currentColor" />
                </svg>
              ))}
            </div>
          </div>
        </div>
        <span className="splash-word text-3xl font-bold tracking-tight text-text">Orby</span>
      </div>
    </div>
  )
}
