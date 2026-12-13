'use client'

import { useEffect, useState } from 'react'
import { Orb } from '@/components/orb'
import { useOrbyOptional } from '@/lib/store'

const MIN_FROM_LOAD_MS = 1400 // a fast load still gets the whole intro: orb rises, wordmark settles
const MIN_ON_SCREEN_MS = 900 // a slow load still shows the orb moving before it leaves, never a blink
const LEAVE_MS = 1100 // matches splash-reveal and splash-orb-out in globals.css

// Covers the app from the first paint of every full load (it is in the server HTML, with a still orb), until the
// data is ready and the intro has played. Then one continuous move: the orb gathers and opens outward while a ring
// cut from its centre reveals the app, which settles into place underneath (globals.css, [data-splash]).
export function OpeningSplash() {
  const ready = useOrbyOptional() !== null
  const [phase, setPhase] = useState<'show' | 'leave' | 'gone'>('show')
  const [mountedAt] = useState(() => (typeof performance === 'undefined' ? 0 : performance.now()))

  useEffect(() => {
    if (!ready || phase !== 'show') return
    // performance.now() counts from the start of the page load.
    const now = performance.now()
    const wait = Math.max(0, MIN_FROM_LOAD_MS - now, mountedAt + MIN_ON_SCREEN_MS - now)
    const leave = setTimeout(() => setPhase('leave'), wait)
    return () => clearTimeout(leave)
  }, [ready, phase, mountedAt])

  useEffect(() => {
    if (phase !== 'leave') return
    // A timer rather than animationend, which never fires when reduced motion turns animations off.
    const gone = setTimeout(() => setPhase('gone'), LEAVE_MS)
    return () => clearTimeout(gone)
  }, [phase])

  if (phase === 'gone') return null
  const leaving = phase === 'leave'
  return (
    <div aria-hidden="true" data-splash={phase} className="splash fixed inset-0 z-[100] bg-[#020409]">
      <div className="splash-halo absolute top-1/2 left-1/2 size-[30rem] -translate-1/2 rounded-full" />
      <div className="absolute top-1/2 left-1/2 -translate-1/2">
        <div
          className={
            leaving
              ? 'animate-[splash-orb-out_1100ms_cubic-bezier(0.6,0,0.2,1)_forwards]'
              : 'animate-[splash-orb-in_1000ms_cubic-bezier(0.22,1,0.36,1)_both]'
          }
        >
          <Orb size={168} className="shadow-[0_0_0_1px_rgba(56,189,248,0.22),0_0_90px_-8px_rgba(56,189,248,0.65)]" />
        </div>
      </div>
      <p
        className={`absolute top-[calc(50%+7.5rem)] left-1/2 -translate-x-1/2 text-2xl font-bold tracking-tight text-white/90 ${
          leaving
            ? 'animate-[splash-word-out_350ms_ease-in_forwards]'
            : 'animate-[splash-word-in_1000ms_cubic-bezier(0.22,1,0.36,1)_250ms_both]'
        }`}
      >
        Orby
      </p>
    </div>
  )
}
