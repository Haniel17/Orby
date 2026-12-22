'use client'

import { useEffect, useState } from 'react'
import { DayHero, DayTiles, LifeTiles } from '@/components/orbit-today'
import { OrbitYear } from '@/components/orbit-year'
import { focusRing } from '@/components/plans-screens'
import { useUndoToast } from '@/components/undo-toast'
import { localToday } from '@/lib/money'

const VIEWS = ['Today', 'Life', 'Year'] as const
// The parts that are not on Today.
const LIFE = ['read', 'vision', 'tree', 'breathe', 'since', 'word', 'ahead']
const YEAR = ['wheel', 'year']

// The day in full: its ring, garden, habits and care, with the slower things on Life. The idea map is on Home.
export function OrbitScreen() {
  const [view, setView] = useState<(typeof VIEWS)[number]>('Today')
  const { node, notify } = useUndoToast()
  // Ticks once a minute so the day rolls over at midnight and "next up" keeps up.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  const today = localToday(now)
  // Opens the view a part is on, then goes to it: from the day ring's planets, and from links such as /orbit#orbit-read.
  const goTo = (key: string) => {
    setView(LIFE.includes(key) ? 'Life' : YEAR.includes(key) ? 'Year' : 'Today')
    requestAnimationFrame(() => document.getElementById(`orbit-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  useEffect(() => {
    const key = /^#orbit-(\w+)$/.exec(location.hash)?.[1]
    if (!key) return
    const id = requestAnimationFrame(() => goTo(key))
    return () => cancelAnimationFrame(id)
  }, [])
  const tab = `relative z-10 grid h-11 place-items-center rounded-pill text-sm font-semibold transition-colors ${focusRing}`

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Orbit</h1>
        <div role="group" aria-label="View" className="relative isolate grid w-full grid-cols-3 rounded-pill bg-surface p-1 sm:w-80">
          <span
            aria-hidden="true"
            className="glow absolute inset-y-1 left-1 rounded-pill bg-pastel-3 transition-[translate] duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
            style={{ width: 'calc((100% - 0.5rem) / 3)', translate: `${VIEWS.indexOf(view) * 100}% 0` }}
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
        </div>
      </div>
      {view === 'Today' && (
        <div className="dash-in flex min-w-0 flex-col gap-4 md:gap-5">
          <DayHero now={now} today={today} onPart={goTo} />
          <DayTiles now={now} today={today} notify={notify} />
        </div>
      )}
      {view === 'Life' && <LifeTiles now={now} today={today} notify={notify} />}
      {view === 'Year' && <OrbitYear today={today} />}
      {node}
    </div>
  )
}
