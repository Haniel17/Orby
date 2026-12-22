// Trail, Orby's daily puzzle: draw one line through every square of the grid, passing the numbered squares in order
// from 1 to the last. Everyone gets the same puzzle each day (Indian date). The puzzle is made from a secret seed on the
// server, so it cannot be worked out ahead of the Start button; the checker is shared and only needs the clues.

// The last day this device saw solved, so Home knows at once (trail-card.tsx). Signing out clears it, by its prefix.
export const TRAIL_DONE_KEY = 'orby:trail:done'

export const SIZE = 6 // the size before VARIETY_FROM
const CLUES_BETWEEN = 8 // numbered squares between the first and the last, before VARIETY_FROM
// From this day each puzzle varies: its size follows the week (Monday gentlest, the weekend biggest), the count of
// numbers varies, and the line is drawn at random. Earlier days keep the first puzzles, so a game in progress when this
// shipped was not swapped under anyone.
export const VARIETY_FROM = '2026-12-15'
const WEEK_SIZE = [7, 5, 6, 6, 6, 7, 7] // Sunday … Saturday

export type Puzzle = { size: number; clues: Record<number, number> } // cell index → its number

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' })

// Today's puzzle day as YYYY-MM-DD on Indian time.
export function trailDay(now: number): string {
  return dayFmt.format(now)
}

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

// A small seeded random generator (mulberry32): same seed, same puzzle.
function random(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function neighbours(cell: number, size: number): number[] {
  const r = Math.floor(cell / size)
  const c = cell % size
  const out: number[] = []
  if (r > 0) out.push(cell - size)
  if (r < size - 1) out.push(cell + size)
  if (c > 0) out.push(cell - 1)
  if (c < size - 1) out.push(cell + 1)
  return out
}

// A random line through every square: depth-first, trying the square with the fewest ways onward first (which almost
// never dead-ends), giving up on a start after a step budget and trying another.
function wanderingPath(size: number, rand: () => number): number[] {
  const total = size * size
  for (;;) {
    const path = [Math.floor(rand() * total)]
    const seen = new Set(path)
    let budget = 20_000
    const walk = (): boolean => {
      if (path.length === total) return true
      if (--budget < 0) return false
      const here = path[path.length - 1]
      const options = neighbours(here, size)
        .filter(n => !seen.has(n))
        .map(n => ({ n, onward: neighbours(n, size).filter(m => !seen.has(m)).length, tie: rand() }))
        .sort((a, b) => a.onward - b.onward || a.tie - b.tie)
      for (const { n } of options) {
        path.push(n)
        seen.add(n)
        if (walk()) return true
        path.pop()
        seen.delete(n)
      }
      return false
    }
    if (walk()) return path
  }
}

// A random line through every square: start from a snake and apply many "backbite" moves (join an end to a square
// next door and reverse the loop that makes), which wanders evenly over all such lines rather than hugging the edges.
function randomPath(size: number, rand: () => number): number[] {
  const total = size * size
  const path = Array.from({ length: total }, (_, i) => {
    const r = Math.floor(i / size)
    return r * size + (r % 2 ? size - 1 - (i % size) : i % size)
  })
  for (let move = 0; move < total * total * 4; move++) {
    if (rand() < 0.5) path.reverse()
    const end = path[total - 1]
    const next = neighbours(end, size)
    const at = path.indexOf(next[Math.floor(rand() * next.length)])
    if (at === total - 2) continue
    for (let i = at + 1, j = total - 1; i < j; i++, j--) [path[i], path[j]] = [path[j], path[i]]
  }
  return path
}

// The day's puzzle and one solution. `secret` keeps the seed private to the server.
export function makePuzzle(day: string, secret: string): Puzzle & { solution: number[] } {
  const rand = random(hash(`${day}:${secret}`))
  const varied = day >= VARIETY_FROM
  const size = varied ? WEEK_SIZE[new Date(`${day}T00:00:00Z`).getUTCDay()] : SIZE
  const solution = varied ? randomPath(size, rand) : wanderingPath(size, rand)
  const between = varied ? Math.round(size * size * (0.18 + rand() * 0.08)) : CLUES_BETWEEN
  const last = solution.length - 1
  const spots = [0]
  for (let i = 1; i <= between; i++) {
    const even = (i * last) / (between + 1)
    const jitter = Math.round((rand() - 0.5) * (last / (between + 1)) * 0.8)
    spots.push(Math.min(last - 1, Math.max(spots[spots.length - 1] + 1, Math.round(even) + jitter)))
  }
  spots.push(last)
  const clues: Record<number, number> = {}
  spots.forEach((at, i) => (clues[solution[at]] = i + 1))
  return { size, clues, solution }
}

export function lastClue(p: Puzzle): number {
  return Math.max(...Object.values(p.clues))
}

// Can the line, as drawn so far, step onto `cell`? Next door to its end, not yet used, and if numbered, the next number
// (the last number only as the very last square).
export function canStep(p: Puzzle, path: number[], cell: number): boolean {
  if (path.length === 0) return p.clues[cell] === 1
  if (path.includes(cell) || !neighbours(path[path.length - 1], p.size).includes(cell)) return false
  const clue = p.clues[cell]
  if (clue === undefined) return true
  const reached = path.filter(c => p.clues[c] !== undefined).length
  return clue === reached + 1 && (clue !== lastClue(p) || path.length === p.size * p.size - 1)
}

// A finished line: every square once, side by side, numbers in order from 1, ending on the last.
export function solves(p: Puzzle, path: unknown): boolean {
  if (!Array.isArray(path) || path.length !== p.size * p.size) return false
  const drawn: number[] = []
  for (const cell of path) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= p.size * p.size || !canStep(p, drawn, cell)) return false
    drawn.push(cell)
  }
  return p.clues[drawn[drawn.length - 1]] === lastClue(p)
}

// "1:05", "12:40", "1:02:03".
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
