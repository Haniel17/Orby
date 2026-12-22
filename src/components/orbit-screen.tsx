'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { OrbitMap } from '@/components/orbit-map'
import { OrbitToday } from '@/components/orbit-today'
import { OrbitYear } from '@/components/orbit-year'
import { focusRing } from '@/components/plans-screens'
import { useUndoToast } from '@/components/undo-toast'
import { localToday } from '@/lib/money'
import { moduleOn } from '@/lib/sample-data'
import { useOrby } from '@/lib/store'

const VIEWS = ['Today', 'Map', 'Year'] as const

export function OrbitScreen() {
  const { state } = useOrby()
  const [view, setView] = useState<(typeof VIEWS)[number]>('Today')
  const { node, notify } = useUndoToast()
  // Ticks once a minute so the day rolls over at midnight and "next up" keeps up.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  const today = localToday(now)
  const planner = moduleOn(state.modules, 'planner')
  const tab = `relative z-10 grid h-11 place-items-center rounded-pill text-sm font-semibold transition-colors ${focusRing}`

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Orbit</h1>
        {/* The week lives in the planner, where plans are dragged about; its tab goes there. */}
        <div
          role="group"
          aria-label="View"
          className="relative isolate grid w-full rounded-pill bg-surface p-1 sm:w-96"
          style={{ gridTemplateColumns: `repeat(${planner ? 4 : 3}, minmax(0, 1fr))` }}
        >
          <span
            aria-hidden="true"
            className="glow absolute inset-y-1 left-1 rounded-pill bg-pastel-3 transition-[translate] duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
            style={{ width: `calc((100% - 0.5rem) / ${planner ? 4 : 3})`, translate: `${VIEWS.indexOf(view) * 100}% 0` }}
          />
          {VIEWS.map(v => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`${tab} ${view === v ? 'text-on-pastel' : 'text-muted hover:text-text'}`}
            >
              {v}
            </button>
          ))}
          {planner && (
            <Link href="/planner" className={`${tab} text-muted hover:text-text`}>
              Week
            </Link>
          )}
        </div>
      </div>
      {view === 'Today' && <OrbitToday now={now} today={today} notify={notify} />}
      {view === 'Map' && <OrbitMap notify={notify} />}
      {view === 'Year' && <OrbitYear today={today} />}
      {node}
    </div>
  )
}
