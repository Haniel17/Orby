'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Play } from 'lucide-react'
import { POINTS } from '@/lib/points'
import { TRAIL_DONE_KEY, trailDay } from '@/lib/trail'

const readDone = () => {
  try {
    return localStorage.getItem(TRAIL_DONE_KEY)
  } catch {
    return null
  }
}

// Today's Trail on Home, there until it is solved and back with the next one at midnight. This device remembers a solve
// (trail-screen.tsx), so the card never flashes up again; the server knows about one made on another device.
export function TrailCard({ now }: { now: Date }) {
  const day = trailDay(now.getTime())
  const [done, setDone] = useState(readDone)
  const [started, setStarted] = useState(false)
  useEffect(() => {
    let live = true
    fetch('/api/trail?mine', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((t: { day: string; started: boolean; ms: number | null } | null) => {
        if (!live || !t) return
        setStarted(t.started)
        if (t.ms !== null) setDone(t.day)
      })
      .catch(() => {}) // offline: the card stays, and Trail itself says it needs a connection
    return () => {
      live = false
    }
  }, [day])
  if (done === day) return null
  return (
    <Link
      href="/play"
      className="group flex min-w-0 items-center gap-4 rounded-card bg-surface p-4 transition-[translate,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(0_0_0/0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.99] md:gap-5 md:p-5"
    >
      <svg aria-hidden="true" viewBox="0 0 4 4" className="size-16 shrink-0 rounded-2xl bg-pastel-2 text-on-pastel md:size-20">
        <path d="M1 0V4M2 0V4M3 0V4M0 1H4M0 2H4M0 3H4" stroke="currentColor" strokeOpacity="0.12" strokeWidth="0.03" />
        <path
          d="M0.5 0.5H3.5V1.5H0.5V2.5H3.5V3.5H0.5"
          pathLength="1"
          className="trail-draw"
          fill="none"
          stroke="var(--pastel-3)"
          strokeWidth="0.42"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="0.5" cy="0.5" r="0.3" fill="currentColor" />
        <circle cx="0.5" cy="3.5" r="0.3" fill="currentColor" />
      </svg>
      <span className="min-w-0 flex-1">
        <span className="block text-lg leading-tight font-semibold text-text">Today’s Trail</span>
        <span className="mt-1 block text-sm text-pretty text-muted">
          {started ? 'You’ve started. The clock is running.' : `One line through every square. Solve it for ${POINTS.trail} points.`}
        </span>
      </span>
      <span className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-text px-4 text-sm font-semibold text-bg md:px-5">
        {started ? <ArrowRight aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-3.5 fill-current" />}
        {started ? 'Carry on' : 'Play'}
      </span>
    </Link>
  )
}
