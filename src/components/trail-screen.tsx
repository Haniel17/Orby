'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Play, RotateCcw, Trophy, Undo2 } from 'lucide-react'
import { initials } from '@/components/avatar'
import { canStep, clock, lastClue, neighbours, solves, type Puzzle } from '@/lib/trail'

// Trail, the daily puzzle (lib/trail.ts): draw one line from 1 through every square, passing the numbers in order.
// Drag on a phone or with a mouse; tap a square on the line to go back to it; arrow keys work too. The server keeps the
// clock (api/trail), and the leaderboard lists everyone with an account.

type Entry = { name: string; ms: number | null; me: boolean }
type Payload = { day: string; started: boolean; ms: number | null; elapsed: number; puzzle: Puzzle | null; board: Entry[] }

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const MEDALS = ['bg-pastel-3', 'bg-pastel-2', 'bg-pastel-1']
const LINE_KEY = 'orby:trail:'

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

  function take(p: Payload) {
    setSince(Date.now() - p.elapsed)
    setData(p)
  }

  useEffect(() => {
    call().then(
      p => {
        take(p)
        setPath(savedLine(p.day))
      },
      e => setError(e.message),
    )
  }, [])

  // The line is kept on this device for the day, so a reload mid-game (or after solving) shows it again.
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
    if (puzzle && open && solves(puzzle, path)) post({ action: 'finish', day, path }).then(take, e => setError((e as Error).message))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new line should send it
  }, [path])

  const solvedMs = data?.ms ?? null
  const rank = solvedMs === null ? 0 : (data?.board.filter(e => e.ms !== null && e.ms < solvedMs).length ?? 0) + 1
  const finishers = data?.board.filter(e => e.ms !== null).length ?? 0

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8">
      <section aria-labelledby="trail-heading" className="flex min-w-0 flex-col gap-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-muted">{data ? dayFmt.format(Date.parse(`${data.day}T00:00:00Z`)) : 'Daily puzzle'}</p>
            <h1 id="trail-heading" className="text-3xl font-semibold tracking-tight text-text md:text-4xl">
              Trail
            </h1>
          </div>
          {data?.started && <Timer since={since} stopped={solvedMs} />}
        </header>

        {error && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
            {error}
          </p>
        )}

        {!data ? (
          <div aria-busy="true" className="aspect-square w-full max-w-[28rem] animate-pulse rounded-card bg-surface" />
        ) : !data.started || !data.puzzle ? (
          <Intro onStart={start} busy={busy} />
        ) : (
          <>
            {solvedMs !== null && (
              <div className="trail-win flex max-w-[28rem] items-center gap-3 rounded-card bg-pastel-3 p-4 text-on-pastel">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-on-pastel text-pastel-3">
                  <Trophy aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-semibold">Solved in {clock(solvedMs)}</p>
                  <p className="text-sm">
                    {rank === 1 ? 'Fastest today so far!' : `#${rank} of ${finishers} today.`} A new Trail comes at midnight.
                  </p>
                </div>
              </div>
            )}
            <Board puzzle={data.puzzle} path={path} onPath={setPath} locked={solvedMs !== null} />
            {solvedMs === null && (
              <div className="flex max-w-[28rem] gap-2.5">
                <button
                  type="button"
                  onClick={() => setPath(p => p.slice(0, -1))}
                  disabled={path.length === 0}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-2 disabled:opacity-40 ${focusRing}`}
                >
                  <Undo2 aria-hidden="true" className="size-4" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={() => setPath([])}
                  disabled={path.length === 0}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-pill bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-2 disabled:opacity-40 ${focusRing}`}
                >
                  <RotateCcw aria-hidden="true" className="size-4" />
                  Clear
                </button>
                <p className="ml-auto self-center text-sm font-medium text-muted tabular-nums">
                  {path.length}/{data.puzzle.size ** 2}
                </p>
              </div>
            )}
          </>
        )}
      </section>

      <Leaderboard board={data?.board ?? null} />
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

function Intro({ onStart, busy }: { onStart: () => void; busy: boolean }) {
  return (
    <div className="flex max-w-[28rem] flex-col gap-5 rounded-card bg-surface p-5 md:p-6">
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
      <p className="-mt-2 text-center text-xs text-muted">The clock starts when you press Start. One go a day.</p>
    </div>
  )
}

// A small solved 3×3 that shows the idea before the real puzzle is revealed.
const EXAMPLE: Puzzle = { size: 3, clues: { 0: 1, 5: 2, 6: 3, 8: 4 } }
const EXAMPLE_LINE = [0, 1, 2, 5, 4, 3, 6, 7, 8]
function ExampleBoard() {
  return <Board puzzle={EXAMPLE} path={EXAMPLE_LINE} onPath={() => {}} locked small />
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
  const centre = (cell: number) => `${(cell % size) + 0.5},${Math.floor(cell / size) + 0.5}`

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
      className={`relative aspect-square w-full touch-none rounded-card bg-surface-2 select-none ${
        small ? 'max-w-40 self-center p-1' : `max-w-[28rem] p-1.5 ${locked ? '' : 'cursor-pointer'} ${focusRing}`
      } ${done && !small ? 'trail-done' : ''}`}
    >
      <div className="grid size-full gap-1" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {Array.from({ length: total }, (_, cell) => (
          <span
            key={cell}
            className={`rounded-[22%] transition-colors duration-150 ${path.includes(cell) ? 'bg-pastel-2/45' : 'bg-surface'}`}
          />
        ))}
      </div>

      {/* The line, drawn over the squares in square units. */}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${size} ${size}`}
        className={`pointer-events-none absolute ${small ? 'inset-1 size-[calc(100%-0.5rem)]' : 'inset-1.5 size-[calc(100%-0.75rem)]'}`}
      >
        {path.length > 1 && (
          <polyline
            points={path.map(centre).join(' ')}
            fill="none"
            stroke="var(--pastel-2)"
            strokeWidth={0.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {path.length > 0 && !locked && (
          <circle cx={(head % size) + 0.5} cy={Math.floor(head / size) + 0.5} r={0.24} fill="var(--pastel-2)" className="trail-head" />
        )}
        {Object.entries(clues).map(([cell, n]) => {
          const c = Number(cell)
          return (
            <g key={cell} transform={`translate(${(c % size) + 0.5} ${Math.floor(c / size) + 0.5})`}>
              <circle r={0.3} fill="var(--text)" />
              {path.includes(c) && <circle r={0.36} fill="none" stroke="var(--text)" strokeWidth={0.05} opacity={0.35} />}
              <text textAnchor="middle" dominantBaseline="central" fontSize={0.3} fontWeight={700} fill="var(--bg)">
                {n}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function Leaderboard({ board }: { board: Entry[] | null }) {
  const played = board?.filter(e => e.ms !== null) ?? []
  const waiting = board?.filter(e => e.ms === null) ?? []
  return (
    <section aria-labelledby="board-heading" className="min-w-0 rounded-card bg-surface p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-3">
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
        <ol className="mt-3 flex flex-col">
          {[...played, ...waiting].map((e, i) => {
            const rank = e.ms === null ? null : i + 1
            return (
              <li
                key={i}
                className={`flex min-h-13 items-center gap-3 rounded-2xl px-2 py-2 ${e.me ? 'bg-surface-2' : ''} ${e.ms === null ? 'opacity-60' : ''}`}
              >
                <span
                  className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${
                    rank !== null && rank <= 3 ? `${MEDALS[rank - 1]} text-on-pastel` : 'text-muted'
                  }`}
                >
                  {rank ?? '–'}
                </span>
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-pastel-4 text-xs font-semibold text-on-pastel"
                >
                  {initials(e.name)}
                </span>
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
