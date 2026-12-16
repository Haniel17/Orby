import { describe, it, expect } from 'vitest'
import { clampCrop, cropRect, photoProblem, ZOOM_MAX } from '@/lib/photo'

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

describe('cropping', () => {
  it('keeps the frame covered: zoom stays 1 to 4 and the picture cannot slide past an edge', () => {
    // 400x200 in a 100 frame: drawn 200x100 at zoom 1, so it can slide 50 sideways and not at all up or down.
    expect(clampCrop(400, 200, 100, { zoom: 1, x: 80, y: -30 })).toEqual({ zoom: 1, x: 50, y: 0 })
    expect(clampCrop(400, 200, 100, { zoom: 0.5, x: 0, y: 0 }).zoom).toBe(1)
    expect(clampCrop(400, 200, 100, { zoom: 9, x: 0, y: 0 }).zoom).toBe(ZOOM_MAX)
    // At zoom 2 it is 400x200, so 150 sideways and 50 up or down.
    expect(clampCrop(400, 200, 100, { zoom: 2, x: -999, y: 999 })).toEqual({ zoom: 2, x: -150, y: 50 })
  })

  it('maps the frame onto the output square', () => {
    // Centred square picture fills the output exactly.
    expect(cropRect(500, 500, 100, { zoom: 1, x: 0, y: 0 }, 256)).toEqual({ x: 0, y: 0, w: 256, h: 256 })
    // Zoom 2, moved 25 right in a 100 frame: 512 wide, centred at 128 + 64.
    expect(cropRect(500, 500, 100, { zoom: 2, x: 25, y: 0 }, 256)).toEqual({ x: -64, y: -128, w: 512, h: 512 })
  })
})
