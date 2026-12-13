'use client'

import { useEffect, useState } from 'react'
import { Orb } from '@/components/orb'
import { useOrbyOptional } from '@/lib/store'

const MIN_SHOW_MS = 1100 // long enough to see the orb ignite, short enough never to feel like waiting
const LEAVE_MS = 700

// Covers the app from the first paint of every full load (it is in the server HTML), until the data is ready.
// Then the orb swells and dissolves while the black fades away, so the app emerges from it.
export function OpeningSplash() {
  const ready = useOrbyOptional() !== null
  const [phase, setPhase] = useState<'show' | 'leave' | 'gone'>('show')

  useEffect(() => {
    if (!ready || phase !== 'show') return
    // performance.now() counts from the start of the page load, so a slow load is not made slower.
    const wait = Math.max(0, MIN_SHOW_MS - performance.now())
    const leave = setTimeout(() => setPhase('leave'), wait)
    return () => clearTimeout(leave)
  }, [ready, phase])

  useEffect(() => {
    if (phase !== 'leave') return
    // A timer rather than animationend, which never fires when reduced motion turns animations off.
    const gone = setTimeout(() => setPhase('gone'), LEAVE_MS)
    return () => clearTimeout(gone)
  }, [phase])

  if (phase === 'gone') return null
  const leaving = phase === 'leave'
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] grid place-items-center bg-[#020409] ${
        leaving ? 'pointer-events-none animate-[splash-out_700ms_cubic-bezier(0.65,0,0.35,1)_forwards]' : ''
      }`}
    >
      <div className="flex flex-col items-center gap-6">
        <div
          className={
            leaving
              ? 'animate-[splash-orb-out_700ms_cubic-bezier(0.5,0,0.2,1)_forwards]'
              : 'animate-[splash-orb-in_900ms_cubic-bezier(0.22,1,0.36,1)]'
          }
        >
          <Orb size={148} className="shadow-[0_0_0_1px_rgba(56,189,248,0.22),0_0_80px_-10px_rgba(56,189,248,0.6)]" />
        </div>
        <p
          className={`text-2xl font-bold tracking-tight text-white/90 ${
            leaving
              ? 'animate-[splash-out_300ms_ease-out_forwards]'
              : 'animate-[splash-word-in_900ms_cubic-bezier(0.22,1,0.36,1)_200ms_both]'
          }`}
        >
          Orby
        </p>
      </div>
    </div>
  )
}
