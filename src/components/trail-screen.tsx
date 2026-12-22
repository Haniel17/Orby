'use client'

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { Play, RotateCcw, Trophy, Undo2 } from 'lucide-react'
import { initials } from '@/components/avatar'
import { canStep, clock, lastClue, neighbours, solves, TRAIL_DONE_KEY, type Puzzle } from '@/lib/trail'

// Trail, the daily puzzle (lib/trail.ts): draw one line from 1 through every square, passing the numbers in order.
// Drag on a phone or with a mouse; tap a square on the line to go back to it; arrow keys work too. The server keeps the
// clock (api/trail). Before Start: the rules and today's leaderboard. While playing: the board. Once solved: the board
// celebrates for a moment, then gives way to your result and the leaderboard, with a countdown to the next Trail.

type Entry = { name: string; ms: number | null; me: boolean; photo?: string }
type Payload = {
  day: string
  started: boolean
  ms: number | null
  elapsed: number
  grid: { size: number; numbers: number }
  puzzle: Puzzle | null
  board: Entry[]
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const MEDALS = ['bg-pastel-3', 'bg-pastel-2', 'bg-pastel-1']
const LINE_KEY = 'orby:trail:'
const CELEBRATE_MS = 1400
const IST_MS = 330 * 60_000
const DAY_MS = 86_400_000

// Each day's line takes one of the pastels, deepened a little so it reads on the light board too.
const TONES = ['--pastel-2', '--pastel-1', '--pastel-3']
const toneOf = (day: string) => TONES[Number(day.slice(8, 10)) % TONES.length]
const toneFor = (day: string) => `color-mix(in oklab, var(${toneOf(day)}) 80%, var(--text))`

function savedLine(day: string): number[] {
  try {
    const line = JSON.parse(localStorage.getItem(LINE_KEY + day) ?? '[]')
    return Array.isArray(line) && line.every(Number.isInteger) ? line : []
  } catch {
    return []
  }
}

async function call(init?: RequestInit): Promise<Payload> {
  const res = await fetch('/api/trail', { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json' } })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? 'Something went wrong. Try again.')
  return body as Payload
}
const post = (body: object) => call({ method: 'POST', body: JSON.stringify(body) })

export function TrailScreen() {
  const [data, setData] = useState<Payload | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [path, setPath] = useState<number[]>([])
  const [since, setSince] = useState(0) // this device's clock time when the server's clock started
  const [celebrating, setCelebrating] = useState(false)

  function take(p: Payload) {
    setSince(Date.now() - p.elapsed)
    setData(p)
    if (p.ms !== null) localStorage.setItem(TRAIL_DONE_KEY, p.day)
  }
  function fresh(p: Payload) {
    take(p)
    setPath(savedLine(p.day))
  }

  useEffect(() => {
    call().then(fresh, e => setError(e.message))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, [])

  // The line is kept on this device for the day, so a reload mid-game shows it again.
  useEffect(() => {
    if (data?.started) localStorage.setItem(LINE_KEY + data.day, JSON.stringify(path))
  }, [path, data?.started, data?.day])

  async function start() {
    setBusy(true)
    setError('')
    try {
      take(await post({ action: 'start' }))
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  // Once the line solves the puzzle, send it for the server to check and stop the clock.
  const puzzle = data?.puzzle ?? null
  const open = data !== null && data.ms === null
  const day = data?.day ?? ''
  useEffect(() => {
    if (puzzle && open && solves(puzzle, path))
      post({ action: 'finish', day, path }).then(
        p => {
          take(p)
          setCelebrating(true)
        },
        e => setError((e as Error).message),
      )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new line should send it
  }, [path])

  useEffect(() => {
    if (!celebrating) return
    const id = setTimeout(() => setCelebrating(false), CELEBRATE_MS)
    return () => clearTimeout(id)
  }, [celebrating])

  const solvedMs = data?.ms ?? null
  const view = !data ? 'loading' : !data.started || !data.puzzle ? 'intro' : solvedMs === null || celebrating ? 'play' : 'done'
  const tone = toneFor(day || '2026-01-01')
  // The game starts from the top and the page stays put until it ends (globals.css, [data-trail-play]).
  const playing = view === 'play'
  useEffect(() => {
    if (playing) window.scrollTo(0, 0)
  }, [playing])

  return (
    <div
      // The app's swipe between tabs keeps off (nav.tsx): every drag here is the line's.
      data-own-touch={playing || undefined}
      data-trail-play={playing || undefined}
      style={{ '--trail': tone, '--trail-soft': `var(${toneOf(day || '2026-01-01')})` } as CSSProperties}
      className={
        view === 'done'
          ? 'mx-auto flex w-full max-w-2xl flex-col gap-5'
          : 'grid gap-6 lg:grid-cols-[minmax(0,30rem)_minmax(20rem,1fr)] lg:items-start lg:gap-8'
      }
    >
      <section aria-labelledby="trail-heading" className="flex min-w-0 flex-col gap-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 id="trail-heading" className="text-3xl font-semibold tracking-tight text-text md:text-4xl">
              Trail
            </h1>
            <p className="mt-1 text-sm text-muted">{data ? dayFmt.format(Date.parse(`${data.day}T00:00:00Z`)) : 'Daily puzzle'}</p>
          </div>
          {view === 'play' ? (
            <Timer since={since} stopped={solvedMs} />
          ) : (
            <Link
              href="/leaderboard"
              className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Trophy aria-hidden="true" className="size-4" />
              Leaderboard
            </Link>
          )}
        </header>

        {error && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}

        {view === 'loading' && (
          <div aria-busy="true" className="aspect-square w-full max-w-[30rem] animate-pulse rounded-card bg-surface" />
        )}
        {view === 'intro' && data && <Intro grid={data.grid} onStart={start} busy={busy} />}
        {view === 'play' && data?.puzzle && <Game puzzle={data.puzzle} path={path} onPath={setPath} solved={solvedMs !== null} />}
      </section>

      {view === 'done' && data && solvedMs !== null && (
        <Leaderboard board={data.board} top={<Result ms={solvedMs} board={data.board} onNewDay={() => call().then(fresh)} />} />
      )}
      {(view === 'intro' || view === 'loading') && <Leaderboard board={data?.board ?? null} />}
      {/* While playing, the board has the phone to itself; a laptop keeps the leaderboard alongside. */}
      {view === 'play' && (
        <div className="hidden max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-card lg:block">
          <Leaderboard board={data?.board ?? null} />
        </div>
      )}
    </div>
  )
}

function Timer({ since, stopped }: { since: number; stopped: number | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (stopped !== null) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [stopped])
  return (
    <p aria-label="Time" className="rounded-pill bg-surface px-4 py-2 text-xl font-semibold text-text tabular-nums">
      {clock(stopped ?? now - since)}
    </p>
  )
}

function Intro({ grid, onStart, busy }: { grid: Payload['grid']; onStart: () => void; busy: boolean }) {
  return (
    <div className="flex w-full max-w-[30rem] flex-col gap-5 rounded-card bg-surface p-5 md:p-6">
      <div className="flex flex-wrap gap-2 text-sm font-semibold text-on-pastel">
        <span className="rounded-pill bg-pastel-2 px-3 py-1">
          Today: {grid.size}×{grid.size}
        </span>
        <span className="rounded-pill bg-pastel-4 px-3 py-1">{grid.numbers} numbers</span>
      </div>
      <ExampleBoard />
      <ol className="flex flex-col gap-2.5 text-sm text-text">
        {[
          'Start on 1 and drag to draw one line.',
          'Pass the numbers in order: 1, 2, 3…',
          'Fill every square to finish. Tap the line to go back.',
        ].map((t, i) => (
          <li key={t} className="flex items-start gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-text text-xs font-bold text-bg">{i + 1}</span>
            <span className="pt-0.5">{t}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onStart}
        disabled={busy}
        className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-pill bg-text px-6 text-base font-semibold text-bg disabled:opacity-60 ${focusRing}`}
      >
        <Play aria-hidden="true" className="size-4 fill-current" />
        {busy ? 'Starting…' : 'Start today’s Trail'}
      </button>
      <p className="-mt-2 text-center text-xs text-muted">
        The clock starts when you press Start. One go a day, a new Trail every midnight.
      </p>
    </div>
  )
}

// A small solved 3×3 that shows the idea before the real puzzle is revealed.
const EXAMPLE: Puzzle = { size: 3, clues: { 0: 1, 5: 2, 6: 3, 8: 4 } }
const EXAMPLE_LINE = [0, 1, 2, 5, 4, 3, 6, 7, 8]
function ExampleBoard() {
  return (
    <div className="mx-auto w-full max-w-40" style={{ '--trail': toneFor('2026-01-01') } as CSSProperties}>
      <Board puzzle={EXAMPLE} path={EXAMPLE_LINE} onPath={() => {}} locked small />
    </div>
  )
}

// The board with what's next above it and Undo / Clear below.
function Game({
  puzzle,
  path,
  onPath,
  solved,
}: {
  puzzle: Puzzle
  path: number[]
  onPath: (change: (line: number[]) => number[]) => void
  solved: boolean
}) {
  const total = puzzle.size ** 2
  const reached = path.filter(c => puzzle.clues[c] !== undefined).length
  const last = lastClue(puzzle)
  const button = `inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-pill bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-2 disabled:opacity-40 sm:flex-none ${focusRing}`
  return (
    <div className="trail-game flex w-full flex-col gap-3">
      <div className="flex items-center gap-3">
        <p className="inline-flex items-center gap-2 text-sm font-medium text-muted">
          {solved ? (
            'Solved!'
          ) : (
            <>
              Next
              <span className="grid size-7 place-items-center rounded-full bg-text text-xs font-bold text-bg tabular-nums">
                {Math.min(reached + 1, last)}
              </span>
            </>
          )}
        </p>
        <div aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
          <div
            className="h-full rounded-full bg-(--trail) transition-[translate] duration-200 ease-out"
            style={{ translate: `${(path.length / total - 1) * 100}% 0` }}
          />
        </div>
        <p className="text-sm font-semibold text-text tabular-nums">
          {path.length}
          <span className="font-normal text-muted">/{total}</span>
        </p>
      </div>
      <Board puzzle={puzzle} path={path} onPath={onPath} locked={solved} />
      {!solved && (
        <div className="flex gap-2.5">
          <button type="button" onClick={() => onPath(p => p.slice(0, -1))} disabled={path.length === 0} className={button}>
            <Undo2 aria-hidden="true" className="size-4" />
            Undo
          </button>
          <button type="button" onClick={() => onPath(() => [])} disabled={path.length === 0} className={button}>
            <RotateCcw aria-hidden="true" className="size-4" />
            Clear
          </button>
        </div>
      )}
    </div>
  )
}

function Board({
  puzzle,
  path,
  onPath,
  locked,
  small = false,
}: {
  puzzle: Puzzle
  path: number[]
  onPath: (change: (line: number[]) => number[]) => void
  locked: boolean
  small?: boolean
}) {
  const { size, clues } = puzzle
  const drawing = useRef(false)
  const total = size * size
  const head = path[path.length - 1]
  const reached = path.filter(c => clues[c] !== undefined).length
  const on = new Set(path)
  const x = (cell: number) => (cell % size) + 0.5
  const y = (cell: number) => Math.floor(cell / size) + 0.5

  function cellAt(e: PointerEvent<HTMLDivElement>): number | null {
    const r = e.currentTarget.getBoundingClientRect()
    const c = Math.floor(((e.clientX - r.left) / r.width) * size)
    const row = Math.floor(((e.clientY - r.top) / r.height) * size)
    return c < 0 || row < 0 || c >= size || row >= size ? null : row * size + c
  }

  // Extend or shorten the line towards `cell`, one square at a time, so a quick drag doesn't skip squares.
  function reach(from: number[], cell: number): number[] {
    let line = from
    for (let guard = 0; guard < total && line[line.length - 1] !== cell; guard++) {
      if (line.length >= 2 && line[line.length - 2] === cell) return line.slice(0, -1)
      const end = line[line.length - 1]
      const dr = Math.floor(cell / size) - Math.floor(end / size)
      const dc = (cell % size) - (end % size)
      const vertical = end + Math.sign(dr) * size
      const sideways = end + Math.sign(dc)
      const tries = Math.abs(dr) >= Math.abs(dc) ? [vertical, sideways] : [sideways, vertical]
      const next = tries.find(n => n !== end && neighbours(end, size).includes(n) && canStep(puzzle, line, n))
      if (next === undefined) break
      line = [...line, next]
    }
    return line
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (locked) return
    const cell = cellAt(e)
    if (cell === null) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    onPath(line => {
      const at = line.indexOf(cell)
      if (at >= 0) return line.slice(0, at + 1)
      return canStep(puzzle, line, cell) ? [...line, cell] : line
    })
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!drawing.current || locked) return
    const cell = cellAt(e)
    if (cell !== null) onPath(line => (line.length === 0 || line[line.length - 1] === cell ? line : reach(line, cell)))
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (locked) return
    if (e.key === 'Backspace') {
      e.preventDefault()
      onPath(line => line.slice(0, -1))
      return
    }
    const dir = ({ ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key]
    if (dir === undefined) return
    e.preventDefault()
    onPath(line => {
      if (line.length === 0) return [Number(Object.keys(clues).find(c => clues[Number(c)] === 1))]
      const end = line[line.length - 1]
      const target = end + dir
      if (!neighbours(end, size).includes(target)) return line
      if (line[line.length - 2] === target) return line.slice(0, -1)
      return canStep(puzzle, line, target) ? [...line, target] : line
    })
  }

  const done = path.length === total && clues[head] === lastClue(puzzle)
  const stop = () => (drawing.current = false)
  const stroke = small ? 0.3 : size >= 7 ? 0.32 : 0.36

  return (
    <div
      role={small ? 'img' : 'application'}
      aria-label={
        small
          ? 'Example: a line from 1 through every square, passing 2 and 3, ending on 4'
          : `Trail board, ${size} by ${size}. ${path.length} of ${total} squares filled, ${reached} of ${lastClue(puzzle)} numbers reached. Arrow keys draw, Backspace undoes.`
      }
      tabIndex={small ? undefined : 0}
      onPointerDown={small ? undefined : down}
      onPointerMove={small ? undefined : move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={small ? undefined : key}
      className={`relative aspect-square w-full touch-none overflow-hidden bg-surface ring-1 ring-text/8 select-none ${
        small ? 'rounded-2xl' : `rounded-card ${locked ? '' : 'cursor-pointer'} ${focusRing}`
      } ${done && !small ? 'trail-done' : ''}`}
    >
      <svg aria-hidden="true" viewBox={`0 0 ${size} ${size}`} className="pointer-events-none absolute inset-0 size-full">
        {/* Squares the line has covered take a wash of its colour. */}
        {Array.from({ length: total }, (_, cell) => (
          <rect
            key={cell}
            x={cell % size}
            y={Math.floor(cell / size)}
            width={1}
            height={1}
            fill="var(--trail)"
            opacity={on.has(cell) ? 0.24 : 0}
            className="transition-opacity duration-200"
          />
        ))}
        {/* Hairline grid. */}
        {Array.from({ length: size - 1 }, (_, i) => (
          <g key={i} stroke="var(--text)" strokeOpacity={0.08} strokeWidth={small ? 0.03 : 0.02}>
            <line x1={i + 1} x2={i + 1} y1={0} y2={size} />
            <line y1={i + 1} y2={i + 1} x1={0} x2={size} />
          </g>
        ))}
        {path.length > 1 && (
          <polyline
            points={path.map(c => `${x(c)},${y(c)}`).join(' ')}
            fill="none"
            stroke="var(--trail)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={done && !small ? 'trail-shine' : undefined}
          />
        )}
        {Object.entries(clues).map(([cell, n]) => {
          const c = Number(cell)
          const passed = on.has(c)
          const next = !locked && !small && n === reached + 1
          return (
            <g key={cell} transform={`translate(${x(c)} ${y(c)})`}>
              {next && <circle r={0.34} fill="none" stroke="var(--text)" strokeWidth={0.04} className="trail-next" />}
              <circle r={0.3} fill={passed ? 'var(--trail)' : 'var(--text)'} className="transition-[fill] duration-200" />
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={0.3}
                fontWeight={700}
                fill={passed ? 'var(--on-pastel)' : 'var(--bg)'}
                className="tabular-nums transition-[fill] duration-200"
              >
                {n}
              </text>
            </g>
          )
        })}
        {/* The end of the line, while drawing: a bead that breathes. */}
        {path.length > 0 && !locked && clues[head] === undefined && (
          <g transform={`translate(${x(head)} ${y(head)})`}>
            <circle r={0.2} fill="var(--trail)" className="trail-head" />
            <circle r={0.09} fill="var(--surface)" />
          </g>
        )}
      </svg>
    </div>
  )
}

// Your result at the top of the leaderboard once solved, with the countdown to tomorrow's Trail.
function Result({ ms, board, onNewDay }: { ms: number; board: Entry[]; onNewDay: () => void }) {
  const finishers = board.filter(e => e.ms !== null).length
  const rank = board.filter(e => e.ms !== null && e.ms < ms).length + 1
  return (
    <div className="rounded-2xl bg-(--trail-soft) p-4 text-on-pastel md:p-5">
      <div className="flex items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-on-pastel text-(--trail-soft)">
          <Trophy aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium opacity-75">You solved today’s Trail in</p>
          <p className="text-4xl leading-tight font-semibold tracking-tight tabular-nums">{clock(ms)}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-on-pastel/15 pt-3 text-sm">
        <p className="font-semibold">{rank === 1 ? 'Fastest today so far' : `#${rank} of ${finishers} today`}</p>
        <NextTrail onNewDay={onNewDay} />
      </div>
    </div>
  )
}

function NextTrail({ onNewDay }: { onNewDay: () => void }) {
  const [now, setNow] = useState(() => Date.now())
  const next = (Math.floor((now + IST_MS) / DAY_MS) + 1) * DAY_MS - IST_MS // the next midnight, Indian time
  const [due] = useState(next)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (now >= due) onNewDay()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, at midnight
  }, [now >= due])
  return (
    <p className="shrink-0 font-medium opacity-75">
      Next in <span className="font-semibold tabular-nums">{clock(Math.max(0, due - now))}</span>
    </p>
  )
}

function Leaderboard({ board, top }: { board: Entry[] | null; top?: ReactNode }) {
  const played = board?.filter(e => e.ms !== null) ?? []
  const waiting = board?.filter(e => e.ms === null) ?? []
  return (
    <section aria-labelledby="board-heading" className={`min-w-0 rounded-card bg-surface p-4 md:p-6 ${top ? 'trail-win' : ''}`}>
      {top}
      <div className={`flex items-baseline justify-between gap-3 px-1 ${top ? 'mt-5' : ''}`}>
        <h2 id="board-heading" className="text-base font-semibold text-text">
          Today’s leaderboard
        </h2>
        {board && (
          <p className="text-xs font-medium text-muted">
            {played.length} of {board.length} solved
          </p>
        )}
      </div>
      {!board ? (
        <div aria-busy="true" className="mt-4 h-48 animate-pulse rounded-2xl bg-surface-2" />
      ) : (
        <ol className="mt-3 flex flex-col gap-0.5">
          {[...played, ...waiting].map((e, i) => {
            const rank = e.ms === null ? null : i + 1
            return (
              <li
                key={i}
                style={{ '--i': i } as CSSProperties}
                className={`trail-row flex min-h-13 items-center gap-3 rounded-2xl px-2 py-2 ${e.me ? 'bg-surface-2' : ''}`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${
                    rank !== null && rank <= 3 ? `${MEDALS[rank - 1]} text-on-pastel` : 'text-muted'
                  }`}
                >
                  {rank ?? '–'}
                </span>
                {e.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a small data URL; next/image adds nothing here
                  <img src={e.photo} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-pastel-4 text-xs font-semibold text-on-pastel"
                  >
                    {initials(e.name)}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate font-medium text-text">
                  {e.name}
                  {e.me && <span className="font-normal text-muted"> (you)</span>}
                </span>
                <span className="shrink-0 text-sm font-semibold text-text tabular-nums">
                  {e.ms === null ? <span className="font-normal text-muted">Not yet</span> : clock(e.ms)}
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
