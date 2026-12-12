import { describe, it, expect } from 'vitest'
import { yBounds } from '@/components/line-chart'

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
