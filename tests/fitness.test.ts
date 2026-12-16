import { describe, it, expect } from 'vitest'
import { changeOver, goalProgress, logWeight, streak, validKg, weighsSince, type Weigh } from '@/lib/fitness'
import { readState } from '@/lib/saved-state'
import { emptyState } from '@/lib/sample-data'
import { orbyReducer } from '@/lib/store'

const w = (date: string, kg: number): Weigh => ({ date, kg })

describe('weight log', () => {
  it('keeps one weigh-in a day, in date order', () => {
    let list = logWeight([], '2026-12-10', 80)
    list = logWeight(list, '2026-12-08', 81.2)
    list = logWeight(list, '2026-12-10', 79.6)
    expect(list).toEqual([w('2026-12-08', 81.2), w('2026-12-10', 79.6)])
  })

  it('accepts real weights to one decimal only', () => {
    expect(validKg(72.4)).toBe(true)
    expect(validKg(72.45)).toBe(false)
    expect(validKg(19)).toBe(false)
    expect(validKg(401)).toBe(false)
    expect(validKg(NaN)).toBe(false)
  })

  it('measures change against the last weigh-in that old, or the first', () => {
    const list = [w('2026-11-01', 82), w('2026-12-09', 80.5), w('2026-12-16', 79.8)]
    expect(changeOver(list, '2026-12-16', 7)).toBe(-0.7)
    expect(changeOver(list, '2026-12-16', 30)).toBe(-2.2)
    expect(changeOver(list, '2026-12-16', 365)).toBe(-2.2)
    expect(changeOver([w('2026-12-16', 80)], '2026-12-16', 7)).toBeUndefined()
    expect(weighsSince(list, '2026-12-16', 7)).toHaveLength(2)
  })

  it('counts a streak ending today, or yesterday before today is logged', () => {
    const list = [w('2026-12-13', 80), w('2026-12-14', 80), w('2026-12-15', 80)]
    expect(streak(list, '2026-12-15')).toBe(3)
    expect(streak(list, '2026-12-16')).toBe(3)
    expect(streak(list, '2026-12-17')).toBe(0)
  })

  it('shows progress from the first weigh-in toward the goal, either way', () => {
    expect(goalProgress([w('2026-12-01', 80), w('2026-12-16', 77)], 70)).toBeCloseTo(0.3)
    expect(goalProgress([w('2026-12-01', 60), w('2026-12-16', 65)], 70)).toBeCloseTo(0.5)
    expect(goalProgress([w('2026-12-01', 80), w('2026-12-16', 82)], 70)).toBe(0)
    expect(goalProgress([w('2026-12-01', 80)], undefined)).toBeUndefined()
  })

  it('logs, removes and sets a goal through the store, refusing bad input, and saves them', () => {
    let s = orbyReducer(emptyState(new Date('2026-12-16T10:00:00Z')), { type: 'logWeight', date: '2026-12-16', kg: 72.4 })
    expect(s.weights).toEqual([w('2026-12-16', 72.4)])
    expect(orbyReducer(s, { type: 'logWeight', date: '2026-12-16', kg: 500 })).toBe(s)
    expect(orbyReducer(s, { type: 'logWeight', date: '2026-02-30', kg: 70 })).toBe(s)
    s = orbyReducer(s, { type: 'setWeightGoal', kg: 68 })
    expect(s.weightGoal).toBe(68)
    const loaded = readState(JSON.stringify(s))
    expect(loaded.recovered).toBe(false)
    expect(loaded.state.weights).toEqual([w('2026-12-16', 72.4)])
    expect(readState(JSON.stringify({ ...s, weights: [w('2026-12-16', 9)] })).recovered).toBe(true)
    s = orbyReducer(s, { type: 'removeWeight', date: '2026-12-16' })
    expect(s.weights).toEqual([])
  })
})
