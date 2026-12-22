'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { FOLD_SHIFT, FoldGradient, RIBBONS, VIEWBOX } from '@/components/mark'
import { useOrbyOptional } from '@/lib/store'

const GROWW_WAIT_MS = 1200 // from page load: Groww holdings get this long to arrive, so the numbers don't change after
const SLOW_MS = 9000 // still no data by now: say so and offer a retry
const LEAVE_MS = 640 // matches the leave animations in globals.css (.splash[data-splash='leave'])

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
  const [introDone, setIntroDone] = useState(false)
  const [slow, setSlow] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // The intro is done when its own animations are, however late the page painted or hydrated. The endless sway is
  // left out; with reduced motion there is nothing to wait for.
  useEffect(() => {
    const intro = (ref.current?.getAnimations({ subtree: true }) ?? []).filter(a => a.effect?.getTiming().iterations !== Infinity)
    const done = () => setIntroDone(true)
    Promise.all(intro.map(a => a.finished)).then(done, done)
  }, [])

  useEffect(() => {
    if (loaded) return
    const t = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(t)
  }, [loaded])

  useEffect(() => {
    if (!loaded || !introDone || phase !== 'show') return
    // performance.now() counts from the start of the page load.
    const wait = settled ? 0 : Math.max(0, GROWW_WAIT_MS - performance.now())
    const leave = setTimeout(() => setPhase('leave'), wait)
    return () => clearTimeout(leave)
  }, [loaded, introDone, settled, phase])

  useEffect(() => {
    if (phase !== 'leave') return
    dispatchEvent(new Event('orby:splash-leave')) // the app lock waits for this before asking for Face ID
    // A timer rather than animationend, which never fires when reduced motion turns animations off.
    const gone = setTimeout(() => setPhase('gone'), LEAVE_MS)
    return () => clearTimeout(gone)
  }, [phase])

  if (phase === 'gone') return null
  return (
    <div ref={ref} data-splash={phase} className="splash fixed inset-0 z-[100] grid place-items-center overflow-hidden">
      <div className="splash-backdrop absolute inset-0 bg-bg" />
      <div aria-hidden="true" className="relative flex flex-col items-center gap-6">
        <div className="splash-mark relative size-32 text-text">
          <div className="splash-breathe size-full">
            {/* The sphere's round clip (globals.css); the ribbons pour in through it from above and below in turn. */}
            <div className="splash-sphere relative size-full">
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
      {slow && !loaded && (
        <div
          role="status"
          className="absolute inset-x-6 bottom-[max(3rem,env(safe-area-inset-bottom))] flex animate-[fade-in_300ms_ease-out] flex-col items-center gap-3 text-center"
        >
          <p className="text-sm text-muted">Orby can’t reach your account yet. Check your connection; it keeps trying.</p>
          <button
            type="button"
            onClick={() => location.reload()}
            className="min-h-11 rounded-pill bg-text px-6 text-sm font-semibold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Try again
          </button>
        </div>
      )}
    </div>
  )
}
