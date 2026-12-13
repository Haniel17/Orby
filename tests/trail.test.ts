import { describe, expect, it } from 'vitest'
import { canStep, clock, lastClue, makePuzzle, solves, trailDay } from '@/lib/trail'

describe('Trail puzzle', () => {
  it('makes the same puzzle for the same day and secret, and a different one otherwise', () => {
    const a = makePuzzle('2026-12-14', 's')
    expect(makePuzzle('2026-12-14', 's').clues).toEqual(a.clues)
    expect(makePuzzle('2026-12-15', 's').clues).not.toEqual(a.clues)
    expect(makePuzzle('2026-12-14', 'other').clues).not.toEqual(a.clues)
  })

  it('always has a solution through every square, with 10 numbers in order', () => {
    for (let d = 1; d <= 60; d++) {
      const p = makePuzzle(`2027-01-${String(d).padStart(2, '0')}`, 'seed')
      expect(new Set(p.solution).size).toBe(36)
      expect(lastClue(p)).toBe(10)
      expect(solves(p, p.solution)).toBe(true)
    }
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
