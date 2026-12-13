import { describe, expect, it } from 'vitest'
import { canStep, clock, lastClue, makePuzzle, solves, trailDay } from '@/lib/trail'

describe('Trail puzzle', () => {
  it('makes the same puzzle for the same day and secret, and a different one otherwise', () => {
    const a = makePuzzle('2026-12-14', 's')
    expect(makePuzzle('2026-12-14', 's').clues).toEqual(a.clues)
    expect(makePuzzle('2026-12-15', 's').clues).not.toEqual(a.clues)
    expect(makePuzzle('2026-12-14', 'other').clues).not.toEqual(a.clues)
  })

  it('keeps the first puzzles before the change: 6 by 6 with 10 numbers', () => {
    const p = makePuzzle('2026-12-14', 'seed')
    expect(p.size).toBe(6)
    expect(lastClue(p)).toBe(10)
    expect(solves(p, p.solution)).toBe(true)
  })

  it('varies from day to day: size follows the week, the numbers and the line change, and it is always solvable', () => {
    const seen = new Set<string>()
    for (let d = 0; d < 90; d++) {
      const day = new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10)
      const p = makePuzzle(day, 'seed')
      expect(p.size).toBe([7, 5, 6, 6, 6, 7, 7][new Date(`${day}T00:00:00Z`).getUTCDay()])
      expect(new Set(p.solution).size).toBe(p.size ** 2)
      expect(lastClue(p)).toBeGreaterThanOrEqual(6)
      expect(solves(p, p.solution)).toBe(true)
      seen.add(JSON.stringify(p.clues))
    }
    expect(seen.size).toBe(90)
  })

  it('refuses lines that skip squares, jump, repeat or take numbers out of order', () => {
    const p = makePuzzle('2026-12-14', 's')
    expect(solves(p, p.solution.slice(0, -1))).toBe(false)
    expect(solves(p, [...p.solution].reverse())).toBe(false)
    const swapped = [...p.solution]
    ;[swapped[3], swapped[20]] = [swapped[20], swapped[3]]
    expect(solves(p, swapped)).toBe(false)
    expect(solves(p, 'nope')).toBe(false)
    expect(solves(p, [...p.solution.slice(0, 35), p.solution[0]])).toBe(false)
  })

  it('only lets the line start on 1 and step to a free square next door', () => {
    const p = makePuzzle('2026-12-14', 's')
    const one = p.solution[0]
    expect(canStep(p, [], one)).toBe(true)
    expect(canStep(p, [one], p.solution[1])).toBe(true)
    expect(canStep(p, [one, p.solution[1]], one)).toBe(false)
  })

  it('names the day on Indian time and writes times as a clock', () => {
    expect(trailDay(Date.parse('2026-12-14T19:00:00Z'))).toBe('2026-12-15')
    expect(clock(65_000)).toBe('1:05')
    expect(clock(3_723_000)).toBe('1:02:03')
  })
})
