import { describe, it, expect } from 'vitest'
import { fitWithin, photoProblem } from '@/lib/photo'

describe('photoProblem', () => {
  it('accepts JPEG, PNG and WebP up to 2 MB', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 1000 })).toBeNull()
    expect(photoProblem({ type: 'image/png', size: 1000 })).toBeNull()
    expect(photoProblem({ type: 'image/webp', size: 2 * 1024 * 1024 })).toBeNull()
  })

  it('refuses other types, including other images', () => {
    expect(photoProblem({ type: 'image/gif', size: 1000 })).toMatch(/JPEG, PNG or WebP/)
    expect(photoProblem({ type: 'image/svg+xml', size: 1000 })).toMatch(/JPEG, PNG or WebP/)
    expect(photoProblem({ type: 'application/pdf', size: 1000 })).toMatch(/JPEG, PNG or WebP/)
    expect(photoProblem({ type: '', size: 1000 })).toMatch(/JPEG, PNG or WebP/)
  })

  it('refuses a file over 2 MB', () => {
    expect(photoProblem({ type: 'image/jpeg', size: 2 * 1024 * 1024 + 1 })).toMatch(/over 2 MB/)
  })
})

describe('fitWithin', () => {
  it('scales the longest side down to the limit and keeps the ratio', () => {
    expect(fitWithin(1000, 500, 256)).toEqual({ w: 256, h: 128 })
    expect(fitWithin(500, 1000, 256)).toEqual({ w: 128, h: 256 })
  })

  it('leaves small pictures at their size', () => {
    expect(fitWithin(100, 50, 256)).toEqual({ w: 100, h: 50 })
  })

  it('never returns a zero side', () => {
    expect(fitWithin(4000, 1, 256)).toEqual({ w: 256, h: 1 })
  })
})
