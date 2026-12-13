import { describe, it, expect } from 'vitest'
import { smoothPath, yBounds } from '@/components/line-chart'

describe('yBounds', () => {
  it("'zero' starts the axis at 0 and ignores non-finite values", () => {
    expect(yBounds([5, 10], 'zero')).toEqual([0, 10])
    expect(yBounds([NaN, 4], 'zero')).toEqual([0, 4])
    expect(yBounds([], 'zero')).toEqual([0, 1])
  })

  it("'auto' fits the data with 10% padding on each side", () => {
    expect(yBounds([100, 200], 'auto')).toEqual([90, 210])
  })

  it("'auto' keeps a range when all values are equal", () => {
    const [lo, hi] = yBounds([50, 50], 'auto')
    expect(hi).toBeGreaterThan(lo)
    expect(lo).toBeCloseTo(45)
    expect(hi).toBeCloseTo(55)
  })

  it("'auto' is NaN-safe and defined with no data", () => {
    expect(yBounds([NaN, 100, 200], 'auto')).toEqual([90, 210])
    expect(yBounds([], 'auto')).toEqual([0, 1])
  })
})

describe('smoothPath', () => {
  // Pull every number after M/C/L out of the path, then keep the y values (odd positions).
  const ys = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 1)

  it('draws nothing for no points and a straight line for two', () => {
    expect(smoothPath([])).toBe('')
    expect(smoothPath([[0, 10], [10, 0]])).toBe('M0.00 10.00 L10.00 0.00')
  })

  it('never overshoots a running total that is flat and then steps', () => {
    const d = smoothPath([[0, 100], [10, 100], [20, 100], [30, 20], [40, 20], [50, 0]])
    expect(d.startsWith('M0.00 100.00 C')).toBe(true)
    for (const y of ys(d)) {
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(100)
    }
  })
})
