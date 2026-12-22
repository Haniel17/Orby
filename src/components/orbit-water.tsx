'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Droplet, Minus, Plus } from 'lucide-react'
import { Round, Tile, type Day } from '@/components/orbit-parts'
import { Roll } from '@/components/roll'
import { bump, WATER_GOAL } from '@/lib/orbit'

// One wave is 60 units long; the path runs two past the glass so it can drift without showing an end.
const WAVE = `M-60 0${' q 15 -5 30 0 t 30 0'.repeat(5)} V 200 H -60 Z`
const GLASS = 'M8 6 L26 146 Q27 154 36 154 H84 Q93 154 94 146 L112 6'
const POUR_MS = 1050 // how long the jug stays after the last tap

// The day's water: a jug tips in and pours each glass. The same card is on Home and in Orbit.
export function Water({ d, log }: Pick<Day, 'd' | 'log'>) {
  const n = d.water ?? 0
  const glass = useId()
  // 'first' while the jug arrives, so the level waits for the stream; 'more' when a tap finds it already pouring.
  const [pour, setPour] = useState<'first' | 'more'>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const level = 150 - Math.min(n / WATER_GOAL, 1) * 128
  const add = (by: number) => {
    clearTimeout(timer.current)
    setPour(by < 0 ? undefined : pour ? 'more' : 'first')
    if (by > 0) timer.current = setTimeout(() => setPour(undefined), POUR_MS)
    log(bump('water', by))
  }
  return (
    <Tile id="water" title="Water" sub={n >= WATER_GOAL ? 'All in' : `${WATER_GOAL - n} to go`} tone="bg-pastel-2 text-on-pastel">
      <div className="mx-auto flex max-w-sm items-center justify-between gap-4">
        <svg viewBox="0 -40 120 198" data-pour={pour} className="water h-44 shrink-0 overflow-visible" aria-hidden="true">
          <clipPath id={glass}>
            <path d={`${GLASS} Z`} />
          </clipPath>
          <path d={`${GLASS} Z`} className="fill-current opacity-[0.07]" />
          <g clipPath={`url(#${glass})`}>
            <g className="water-level" style={{ transform: `translateY(${n === 0 ? 160 : level}px)` }}>
              <path
                d={WAVE}
                className="water-wave fill-current opacity-25"
                style={{ animationDuration: '7s', animationDirection: 'reverse' }}
              />
              <path d={WAVE} className="water-wave fill-current opacity-45" />
            </g>
          </g>
          <path d={GLASS} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M22 26 L33 112" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="4" strokeLinecap="round" />
          <rect x="57" y="-45" width="6" rx="3" className="water-pour fill-current" style={{ height: level + 49 }} />
          <g className="water-jug">
            <path d="M66 -46 H104 L99 -10 Q98 -5 93 -5 H77 Q72 -5 71 -10 Z" className="fill-current opacity-25" />
            <path
              d="M104 -40 Q118 -38 114 -26 Q111 -16 101 -18 M60 -48 H104 L99 -10 Q98 -5 93 -5 H77 Q72 -5 71 -10 L67 -40 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        </svg>
        <div className="flex min-w-0 flex-1 flex-col items-center gap-4">
          <p className="flex items-baseline text-6xl font-extrabold tracking-tighter" aria-live="polite">
            <Roll value={n} />
            <span className="text-2xl font-semibold opacity-70">/{WATER_GOAL}</span>
          </p>
          <div aria-hidden="true" className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: WATER_GOAL }, (_, i) => (
              <Droplet key={`${i}${i < n}`} className={`size-4 ${i < n ? 'lit fill-current' : 'opacity-40'}`} />
            ))}
          </div>
          <div className="flex items-center gap-3">
            <Round label="One glass less" onClick={() => add(-1)}>
              <Minus aria-hidden="true" className="size-4" />
            </Round>
            <Round label="Add a glass of water" strong onClick={() => add(1)}>
              <Plus aria-hidden="true" className="size-6" />
            </Round>
          </div>
        </div>
      </div>
    </Tile>
  )
}
