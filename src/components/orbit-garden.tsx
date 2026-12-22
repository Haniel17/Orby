'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { Flame, Moon, Sparkles, Sun, Sunrise, Sunset, type LucideIcon } from 'lucide-react'
import { Tile } from '@/components/orbit-parts'
import { focusRing } from '@/components/plans-screens'
import { Roll } from '@/components/roll'
import { callBoard, useBoard } from '@/lib/board'
import { EMPTY_ORBIT, habitStreak, logDay, skyAt, type Sky } from '@/lib/orbit'
import { isoOf } from '@/lib/planner'
import { levelOf, pointsToday } from '@/lib/points'
import { useOrby } from '@/lib/store'
import { trailDay } from '@/lib/trail'

const num = new Intl.NumberFormat('en-IN')
const pts = (n: number) => `${num.format(n)} ${n === 1 ? 'point' : 'points'}`

// Today's points: what the server has counted, or what this device can already see, whichever is further along.
function usePoints(now: Date) {
  const { state } = useOrby()
  const board = useBoard()
  const counted = Object.values(board?.me?.today ?? {}).reduce<number>((a, n) => a + (n ?? 0), 0)
  return { board, today: Math.max(counted, pointsToday(state, trailDay(now.getTime()))) }
}

const SKIES: { sky: Sky; label: string; Icon: LucideIcon }[] = [
  { sky: 'dawn', label: 'Sunrise', Icon: Sunrise },
  { sky: 'day', label: 'Day', Icon: Sun },
  { sky: 'dusk', label: 'Sunset', Icon: Sunset },
  { sky: 'night', label: 'Night', Icon: Moon },
]
// Fixed, so the same stars and lanterns are there every night.
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 263) % 1200, y: (i * 89) % 150, r: 0.8 + ((i * 7) % 5) / 4, i }))
const LANTERNS = [
  [330, 150],
  [505, 110],
  [655, 165],
  [790, 95],
  [905, 140],
]
const PINES = [300, 332, 358, 690, 716, 748, 772, 940, 968]

// The habits as a garden by a lake: each is a flower that opens when it is done, under a sky that follows the clock.
export function Garden({ now, today }: { now: Date; today: Date }) {
  const { state, changeOrbit, saveNow } = useOrby()
  const { board, today: points } = usePoints(now)
  useEffect(() => {
    void saveNow()
      .then(() => callBoard())
      .catch(() => null) // offline: this device's own count is shown
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open; saveNow is a new function on every change
  }, [])
  const [picked, setPicked] = useState<Sky | null>(null)
  const o = state.orbit ?? EMPTY_ORBIT
  const iso = isoOf(today)
  const live = skyAt(now.getHours() + now.getMinutes() / 60)
  const sky = picked ?? live
  const done = o.days[iso]?.habits ?? []
  const open = o.habits.filter(h => done.includes(h.id)).length
  const chip = `inline-flex h-9 items-center gap-1.5 rounded-pill bg-(--garden-chip) px-3 text-sm font-semibold`

  return (
    <section aria-labelledby="garden-title" data-sky={sky} className="garden relative isolate h-80 overflow-hidden rounded-card md:h-88">
      {SKIES.map(s => (
        <span key={s.sky} aria-hidden="true" className={`garden-sky garden-${s.sky}`} data-on={s.sky === sky} />
      ))}
      <svg viewBox="0 0 1200 340" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 -z-10 size-full" aria-hidden="true">
        <defs>
          <radialGradient id="garden-glow">
            <stop offset="0" stopColor="#fff3c4" stopOpacity="0.9" />
            <stop offset="1" stopColor="#ffd98a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="garden-stars" fill="#fff">
          {STARS.map(s => (
            <circle key={s.i} cx={s.x} cy={s.y} r={s.r} className="garden-star" style={{ '--i': s.i % 9 } as CSSProperties} />
          ))}
        </g>
        <g className="garden-sun">
          <circle r="95" fill="url(#garden-glow)" />
          <circle r="25" fill="#ffd866" />
        </g>
        <g className="garden-moon">
          <circle r="70" fill="url(#garden-glow)" opacity="0.45" />
          <circle r="21" fill="#f6f0df" />
          <circle cx="-7" cy="-5" r="4" fill="#dcd3bd" />
          <circle cx="7" cy="6" r="5.5" fill="#dcd3bd" />
        </g>
        <g className="garden-clouds">
          {[
            [420, 92, 1],
            [720, 62, 0.8],
            [860, 118, 1.1],
          ].map(([x, y, k], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${k})`} className={i === 1 ? 'max-md:hidden' : ''}>
              <path
                className="garden-cloud"
                style={{ '--i': i } as CSSProperties}
                d="M-46 14 a14 14 0 0 1 8 -26 a22 22 0 0 1 40 -6 a17 17 0 0 1 30 10 a12 12 0 0 1 4 22 Z"
              />
            </g>
          ))}
        </g>
        <g className="garden-balloon">
          <g className="garden-float">
            <path d="M0 -34 C24 -34 32 -10 20 6 L8 22 H-8 L-20 6 C-32 -10 -24 -34 0 -34 Z" fill="#f2845c" />
            <path d="M0 -34 C10 -20 9 6 4 22 H-4 C-9 6 -10 -20 0 -34 Z" fill="#fff1d0" />
            <path d="M-6 22 L-5 32 M6 22 L5 32" stroke="#6b4a35" strokeWidth="1.5" />
            <rect x="-6" y="32" width="12" height="9" rx="2" fill="#6b4a35" />
          </g>
        </g>
        <path className="garden-far" d="M0 215 C150 160 260 205 400 182 S700 150 850 188 S1080 160 1200 196 V340 H0 Z" />
        <rect className="garden-lake" y="212" width="1200" height="128" />
        <g className="garden-shine" stroke="#fff" strokeWidth="2" strokeLinecap="round">
          <path d="M560 224 h46 M640 232 h60 M580 240 h26 M730 226 h28 M470 234 h34" />
        </g>
        <g transform="translate(455 232)">
          <g className="garden-boat">
            <path d="M0 -26 V0 H-15 Z M3 -20 V0 H13 Z" fill="#fffaf0" />
            <path d="M-19 3 H19 L12 11 H-12 Z" fill="#b5533c" />
          </g>
        </g>
        <path className="garden-mid" d="M0 262 C200 226 380 262 560 250 S900 226 1200 250 V340 H0 Z" />
        <g className="garden-pine">
          {PINES.map((x, i) => (
            <path
              key={x}
              transform={`translate(${x} ${248 + (i % 3) * 3}) scale(${0.8 + (i % 4) * 0.12})`}
              d="M0 -46 L12 -22 H7 L16 0 H-16 L-7 -22 H-12 Z"
            />
          ))}
        </g>
        <g transform="translate(830 226)">
          <circle className="garden-lamp" cx="11" cy="16" r="46" fill="url(#garden-glow)" />
          <path d="M-22 4 H28 V32 H-22 Z" fill="#c9674a" />
          <path d="M-29 6 L3 -20 L35 6 Z" fill="#7a3b2e" />
          <rect x="5" y="11" width="12" height="11" rx="1" className="garden-window" />
          <rect x="-13" y="13" width="10" height="19" rx="1" fill="#7a3b2e" />
        </g>
        <path className="garden-near" d="M0 292 C260 262 460 296 640 284 S980 268 1200 288 V340 H0 Z" />
        <g className="garden-lanterns">
          {LANTERNS.map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y})`}>
              <g className="garden-float" style={{ '--i': i } as CSSProperties}>
                <circle r="24" fill="url(#garden-glow)" opacity="0.7" />
                <path d="M-6 -9 H6 L8 8 H-8 Z" fill="#ffb35c" />
              </g>
            </g>
          ))}
        </g>
      </svg>

      <div className="flex items-start justify-between gap-3 p-5">
        <div className="min-w-0">
          <h2 id="garden-title" className="text-xl font-semibold">
            Your garden
          </h2>
          <p className="text-sm font-medium">
            {o.habits.length ? `${open} of ${o.habits.length} in bloom` : 'Add a habit and it grows here.'}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row-reverse">
          <Link href="/leaderboard" className={`${chip} ${focusRing}`}>
            <Sparkles aria-hidden="true" className="size-4" />
            <span className="flex items-center gap-1">
              <Roll value={points} />
              {points === 1 ? 'point' : 'points'} today
            </span>
          </Link>
          {board?.me && board.me.streak > 0 && (
            <span className={chip}>
              <Flame aria-hidden="true" className="size-4" />
              {board.me.streak} {board.me.streak === 1 ? 'day' : 'days'}
            </span>
          )}
        </div>
      </div>
      <div role="group" aria-label="Sky" className="mx-5 -mt-1 inline-flex rounded-pill bg-(--garden-chip)">
        {SKIES.map(({ sky: s, label, Icon }) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === sky}
            aria-label={label}
            title={label}
            onClick={() => setPicked(s === live ? null : s)}
            className={`grid size-10 place-items-center rounded-full transition-colors ${focusRing} ${s === sky ? 'bg-(--garden-ink) text-(--garden-paper)' : ''}`}
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        ))}
      </div>

      <ul className="absolute inset-x-2 bottom-0 flex items-end justify-center md:inset-x-10">
        {o.habits.map((h, i) => {
          const on = done.includes(h.id)
          const run = habitStreak(o, h.id, today)
          return (
            <li key={h.id} className="flex min-w-0 flex-1 justify-center">
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={`Done today: ${h.name}`}
                onClick={() =>
                  changeOrbit(x =>
                    logDay(x, iso, d => ({
                      habits: d.habits?.includes(h.id) ? d.habits.filter(k => k !== h.id) : [...(d.habits ?? []), h.id],
                    })),
                  )
                }
                className="flower group relative block w-full max-w-15 outline-none sm:max-w-17"
                style={{ '--i': i } as CSSProperties}
              >
                <Flower kind={i} open={on} />
                <span
                  aria-hidden="true"
                  translate="no"
                  className="pointer-events-none absolute bottom-full left-1/2 z-10 max-w-36 -translate-x-1/2 truncate rounded-xl bg-(--garden-ink) px-2.5 py-1 text-xs font-semibold text-(--garden-paper) opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {h.name}
                  {run > 1 && ` · ${run}`}
                </span>
              </button>
            </li>
          )
        })}
        {o.habits.length === 0 && (
          <li className="pb-6">
            <button
              type="button"
              onClick={() => {
                const box = document.querySelector<HTMLInputElement>('#orbit-habits input[name="text"]')
                box?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                box?.focus({ preventScroll: true })
              }}
              className={`h-11 rounded-pill bg-(--garden-ink) px-5 text-sm font-semibold text-(--garden-paper) ${focusRing}`}
            >
              Plant the first one
            </button>
          </li>
        )}
      </ul>
    </section>
  )
}

const around = (n: number) => Array.from({ length: n }, (_, i) => (i * 360) / n)
const BLOOMS = [
  // daisy
  <g key="0">
    {around(9).map(a => (
      <ellipse key={a} cx="0" cy="-12" rx="5" ry="10" fill="#ff9d76" transform={`rotate(${a})`} />
    ))}
    <circle r="6.5" fill="#ffe08a" />
  </g>,
  // violet
  <g key="1">
    {around(5).map(a => (
      <circle key={a} cx="0" cy="-10" r="8.5" fill="#9c9bee" transform={`rotate(${a})`} />
    ))}
    <circle r="5" fill="#fff4cf" />
  </g>,
  // tulip
  <g key="2" transform="translate(0 4)">
    <path d="M-13 -18 Q-6 -10 0 -22 Q6 -10 13 -18 Q17 8 0 10 Q-17 8 -13 -18 Z" fill="#f59aa9" />
    <path d="M-5 -13 Q0 -22 5 -13 Q9 6 0 10 Q-9 6 -5 -13 Z" fill="#ffbfc6" />
  </g>,
  // lupin
  <g key="3" transform="translate(0 6)">
    {[0, 1, 2, 3, 4, 5].map(r => (
      <g key={r} fill={r % 2 ? '#a5dcc0' : '#d4f0dd'}>
        <circle cx={-(6 - r)} cy={-r * 6.5} r={6 - r * 0.6} />
        <circle cx={6 - r} cy={-r * 6.5} r={6 - r * 0.6} />
      </g>
    ))}
  </g>,
  // pompom
  <g key="4">
    {around(8).map(a => (
      <circle key={a} cx="0" cy="-10" r="6" fill="#ffc75f" transform={`rotate(${a})`} />
    ))}
    <circle r="9" fill="#ffe3a3" />
  </g>,
]
function Flower({ kind, open }: { kind: number; open: boolean }) {
  const tall = [76, 88, 66, 82, 72][kind % 5]
  return (
    <svg viewBox="-28 -112 56 116" className="flower-svg block h-auto w-full overflow-visible" aria-hidden="true">
      <g className="flower-sway">
        <path
          d={`M0 4 Q${kind % 2 ? 5 : -5} ${-tall / 2} 0 ${-tall}`}
          fill="none"
          stroke="#2f7d52"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path d="M0 -18 Q-20 -22 -19 -38 Q-3 -34 0 -18 Z M0 -28 Q18 -32 18 -47 Q3 -43 0 -28 Z" fill="#a4e0ac" />
        <g transform={`translate(0 ${-tall})`}>
          <path className="flower-bud" data-open={open} d="M0 -19 Q14 -4 0 8 Q-14 -4 0 -19 Z" fill="#c9f0c4" />
          <g className="flower-bloom" data-open={open}>
            {BLOOMS[kind % 5]}
          </g>
        </g>
      </g>
    </svg>
  )
}

// Where the leaves sit: rings of an oval crown, filled from the outside in. The first ones blossom first.
const LEAVES = Array.from({ length: 84 }, (_, i) => {
  const a = i * 2.39996
  const r = Math.sqrt((84 - i) / 84)
  return { x: Math.cos(a) * r * 82, y: Math.sin(a) * r * 54, turn: (i * 47) % 180, i }
})
const PINKS = ['#f7a8bd', '#ffc9d6', '#f48fae']
const GREENS = ['#5fae7b', '#79c491', '#4c9a69']

// The tree is the level: it gets bigger with each one and blossoms on the way to the next.
export function Tree({ now }: { now: Date }) {
  const { board, today } = usePoints(now)
  const [falls, setFalls] = useState(0)
  const mine = board?.board.find(r => r.me)
  const total = mine?.all ?? today
  const level = levelOf(total)
  const part = (total - level.from) / (level.to - level.from)
  const size = 0.62 + Math.min(level.level - 1, 9) * 0.042
  const above = mine && board?.board.filter(r => r.weekRank < mine.weekRank).sort((a, b) => b.weekRank - a.weekRank)[0]
  return (
    <Tile id="tree" title="Your tree" sub={`Level ${level.level} · ${level.title}`} tone="bg-pastel-2 text-on-pastel">
      <button
        type="button"
        aria-label="Shake the tree"
        onClick={() => setFalls(n => n + 1)}
        className={`mx-auto block w-full max-w-72 cursor-pointer rounded-2xl ${focusRing}`}
      >
        <svg viewBox="-110 -190 220 205" className="w-full overflow-visible" aria-hidden="true">
          <ellipse cy="4" rx="96" ry="11" fill="#5fae7b" opacity="0.75" />
          <g key={falls} className={falls ? 'tree-shake' : ''}>
            <g className="tree-size" style={{ transform: `scale(${size})` }}>
              <path
                d="M-9 6 Q-3 -40 -5 -74 Q-26 -92 -46 -112 L-41 -116 Q-20 -98 -4 -92 L-3 -138 H3 L4 -96 Q22 -106 40 -126 L45 -121 Q28 -98 6 -78 Q3 -40 10 6 Z"
                fill="#8a5a44"
              />
              <g transform="translate(0 -128)">
                {LEAVES.map(l => {
                  const pink = l.i < part * LEAVES.length
                  return (
                    <ellipse
                      key={l.i}
                      cx={l.x}
                      cy={l.y}
                      rx={12}
                      ry={8}
                      transform={`rotate(${l.turn} ${l.x} ${l.y})`}
                      className="tree-leaf"
                      fill={(pink ? PINKS : GREENS)[l.i % 3]}
                    />
                  )
                })}
              </g>
            </g>
          </g>
          {falls > 0 &&
            LEAVES.slice(0, 14).map(l => (
              <ellipse
                key={`${falls}-${l.i}`}
                cx={l.x * size}
                cy={-120 * size + l.y * 0.5}
                rx="6"
                ry="4"
                fill={PINKS[l.i % 3]}
                className="tree-petal"
                style={{ '--i': l.i, '--dx': `${((l.i * 37) % 50) - 25}px`, '--dy': `${120 * size - l.y * 0.5}px` } as CSSProperties}
              />
            ))}
        </svg>
      </button>
      <div
        role="progressbar"
        aria-label={`Progress to level ${level.level + 1}`}
        aria-valuemin={level.from}
        aria-valuemax={level.to}
        aria-valuenow={total}
        className="mt-3 h-2.5 overflow-hidden rounded-pill bg-on-pastel/15"
      >
        <span className="grow-bar block h-full rounded-pill bg-on-pastel" style={{ width: `${part * 100}%` }} />
      </div>
      <p className="mt-2 text-sm font-medium">
        {pts(level.to - total)} to level {level.level + 1}
      </p>
      <Link href="/leaderboard" className={`mt-4 block rounded-2xl bg-on-pastel/10 px-4 py-3 text-sm font-medium ${focusRing}`}>
        {!board ? (
          'See the leaderboard'
        ) : !mine ? (
          <>
            <strong>Join the leaderboard</strong> to keep your points and race others.
          </>
        ) : above ? (
          <>
            You’re <strong>#{mine.weekRank}</strong> this week. {pts(above.week - mine.week + 1)} to pass{' '}
            <span translate="no">{above.name}</span>.
          </>
        ) : (
          <>
            You’re <strong>#1</strong> this week. Keep it.
          </>
        )}
      </Link>
    </Tile>
  )
}
