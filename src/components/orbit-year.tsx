'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { Tile } from '@/components/orbit-parts'
import { Roll } from '@/components/roll'
import { AREAS, dayScore, EMPTY_ORBIT } from '@/lib/orbit'
import { addDays, isoOf } from '@/lib/planner'
import { useOrby } from '@/lib/store'

const START = AREAS.map(() => 5)
const R = 110
const point = (i: number, v: number): [number, number] => {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / AREAS.length
  return [Math.cos(a) * R * (v / 10), Math.sin(a) * R * (v / 10)]
}
const outline = (vs: number[]) => vs.map((v, i) => point(i, v).join(',')).join(' ')

// Follows its target on a soft spring, so the shape flows to each new score instead of jumping.
function useGlide(target: number[]): number[] {
  const [shown, setShown] = useState(() => target.map(() => 0))
  const pos = useRef(shown)
  const speed = useRef(target.map(() => 0))
  const key = target.join()
  useEffect(() => {
    const goal = key.split(',').map(Number)
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let last = performance.now()
    let frame = requestAnimationFrame(function step(t) {
      const dt = Math.min(0.032, Math.max(0, (t - last) / 1000))
      last = t
      let moving = false
      pos.current = pos.current.map((p, i) => {
        speed.current[i] += ((goal[i] - p) * 170 - speed.current[i] * 17) * dt
        const next = p + speed.current[i] * dt
        if (still || (Math.abs(goal[i] - next) < 0.005 && Math.abs(speed.current[i]) < 0.05)) return goal[i]
        moving = true
        return next
      })
      setShown(pos.current)
      if (moving) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [key])
  return shown
}

export function OrbitYear({ today }: { today: Date }) {
  return (
    <div className="dash-in flex min-w-0 flex-col gap-4 md:gap-5">
      <Wheel />
      <YearGrid today={today} />
    </div>
  )
}

function Wheel() {
  const { state, changeOrbit } = useOrby()
  const saved = (state.orbit ?? EMPTY_ORBIT).wheel
  const scores = saved ?? START
  const shown = useGlide(scores)
  const [held, setHeld] = useState<number | null>(null)
  const set = (i: number, v: number) =>
    changeOrbit(o => ({ ...o, wheel: (o.wheel ?? START).map((x, k) => (k === i ? Math.min(10, Math.max(1, Math.round(v))) : x)) }))
  const low = Math.min(...scores)
  const lowest = AREAS[scores.indexOf(low)]

  // On the wheel itself: press near an area's line and pull its point in or out.
  const pull = (e: PointerEvent<SVGSVGElement>, axis: number | null) => {
    const b = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width - 0.5) * 320
    const y = ((e.clientY - b.top) / b.height - 0.5) * 320
    const turn = (Math.atan2(y, x) + Math.PI / 2 + 2 * Math.PI) / (2 * Math.PI)
    const i = axis ?? Math.round(turn * AREAS.length) % AREAS.length
    const [ux, uy] = point(i, 10)
    const v = ((x * ux + y * uy) / (R * R)) * 10
    if (Math.min(10, Math.max(1, Math.round(v))) !== scores[i]) set(i, v)
    return i
  }

  return (
    <Tile
      id="wheel"
      title="Life wheel"
      sub={
        <>
          average <Roll value={(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)} />
        </>
      }
    >
      <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-10">
        <svg
          viewBox="-160 -160 320 320"
          aria-hidden="true"
          onPointerDown={e => {
            // A finger must land on a point, so scrolling past the wheel never changes a score.
            if (e.pointerType !== 'mouse' && !(e.target as Element).closest('[data-own-touch]')) return
            e.currentTarget.setPointerCapture(e.pointerId)
            setHeld(pull(e, null))
          }}
          onPointerMove={e => held !== null && pull(e, held)}
          onPointerUp={() => setHeld(null)}
          onPointerCancel={() => setHeld(null)}
          className="mx-auto w-full max-w-md cursor-pointer text-text select-none"
        >
          {[2, 4, 6, 8, 10].map(v => (
            <polygon key={v} points={outline(AREAS.map(() => v))} fill="none" stroke="currentColor" strokeOpacity="0.13" />
          ))}
          {AREAS.map((a, i) => {
            const [x, y] = point(i, 10)
            const [lx, ly] = point(i, 12.6)
            return (
              <g key={a}>
                <line x2={x} y2={y} stroke="currentColor" strokeOpacity="0.13" />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="currentColor"
                  className={`text-[12px] transition-opacity ${held === i ? 'font-bold' : 'font-medium opacity-70'}`}
                >
                  {a}
                </text>
              </g>
            )
          })}
          <polygon
            points={outline(shown)}
            fill="var(--pastel-3)"
            fillOpacity="0.6"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {shown.map((v, i) => {
            const [x, y] = point(i, v)
            return (
              <g key={i} data-own-touch="" className="touch-none">
                <circle cx={x} cy={y} r="22" fill="transparent" />
                <circle
                  cx={x}
                  cy={y}
                  r={held === i ? 9 : 6}
                  fill="var(--surface)"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  className="transition-[r]"
                />
              </g>
            )
          })}
        </svg>
        <div className="flex min-w-0 flex-col gap-1">
          {AREAS.map((a, i) => (
            <div key={a} className="flex min-h-11 items-center gap-3">
              <span className="w-16 shrink-0 text-sm font-medium">{a}</span>
              <div className="relative flex h-6 min-w-0 flex-1 gap-1 rounded-lg has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-4 has-[input:focus-visible]:outline-accent">
                {Array.from({ length: 10 }, (_, n) => (
                  <span
                    key={n}
                    aria-hidden="true"
                    className={`flex-1 rounded-md transition-colors duration-300 ${n < scores[i] ? 'bg-pastel-3' : 'bg-surface-2'}`}
                    style={{ transitionDelay: `${n * 12}ms` }}
                  />
                ))}
                {/* The real slider lies over the segments: it takes the drag, the keys and the screen reader. */}
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={scores[i]}
                  aria-label={a}
                  onChange={e => set(i, Number(e.target.value))}
                  className="absolute -inset-y-2.5 -left-2 h-11 w-[calc(100%+1rem)] cursor-pointer opacity-0"
                />
              </div>
              <span className="w-6 shrink-0 text-right font-bold">
                <Roll value={scores[i]} />
              </span>
            </div>
          ))}
          <p className="mt-3 text-sm text-muted" aria-live="polite">
            {!saved ? (
              'Pull a point or a bar to where each part of life is now.'
            ) : scores.every(s => s === low) ? (
              'Every side is even.'
            ) : (
              <>
                Lowest right now: <strong className="text-text">{lowest}</strong>. Start there.
              </>
            )}
          </p>
        </div>
      </div>
    </Tile>
  )
}

function YearGrid({ today }: { today: Date }) {
  const { state } = useOrby()
  const year = today.getUTCFullYear()
  const jan1 = new Date(Date.UTC(year, 0, 1))
  const count = Math.round((Date.UTC(year + 1, 0, 1) - jan1.getTime()) / 86_400_000)
  const gone = Math.round((today.getTime() - jan1.getTime()) / 86_400_000)
  const lead = (jan1.getUTCDay() + 6) % 7
  const logged = Object.keys(state.orbit?.days ?? {}).filter(d => d.startsWith(`${year}-`)).length
  return (
    <Tile id="year" title={String(year)} sub={`${count - gone - 1} days left`}>
      <div
        role="img"
        aria-label={`Day ${gone + 1} of ${count}. ${logged} days logged in Orbit.`}
        className="grid grid-flow-col grid-rows-7 gap-px sm:gap-1"
        style={{ gridTemplateColumns: `repeat(${Math.ceil((lead + count) / 7)}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: count }, (_, i) => {
          const iso = isoOf(addDays(jan1, i))
          const score = state.orbit?.days[iso] ? dayScore(state, iso) : 0
          return (
            <span
              key={iso}
              className={`aspect-square rounded-[2px] sm:rounded-[4px] ${i === gone ? 'day-now ring-2 ring-text' : 'day-dot'} ${i > gone ? 'bg-surface-2' : ''}`}
              style={
                {
                  '--w': Math.floor((lead + i) / 7),
                  gridRowStart: i === 0 ? lead + 1 : undefined,
                  background: i <= gone ? `color-mix(in oklab, var(--pastel-3) ${25 + score * 0.75}%, var(--surface-2))` : undefined,
                } as CSSProperties
              }
            />
          )
        })}
      </div>
      <p className="mt-4 text-sm text-muted">
        Every day is a square. The more of a day you log, the brighter it glows{logged > 0 ? ` · ${logged} logged so far` : ''}.
      </p>
    </Tile>
  )
}
