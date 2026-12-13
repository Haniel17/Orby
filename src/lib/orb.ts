// Orby's orb: a sphere of glowing energy strands. Each strand is a great circle of the sphere with a gently
// wobbling radius, tilted at its own angle and turning slowly around the vertical axis. Pure, so the animated
// logo (components/orb.tsx) and the still app icon (components/app-icon-image.tsx) draw the same shape.

export const STRANDS = 14
const GOLDEN = 2.399963 // radians; spreads strand starting angles evenly around the sphere

export interface OrbStrand {
  // Points on the unit sphere's surface (radius about 1), as [x, y, depth]: depth 1 faces the viewer, -1 is behind.
  points: [number, number, number][]
  hue: number // 185–225: cyan to electric blue
}

// t is in seconds. The shape repeats smoothly; nothing jumps at any t.
export function orbStrands(t: number, steps = 72): OrbStrand[] {
  const strands: OrbStrand[] = []
  for (let i = 0; i < STRANDS; i++) {
    const tilt = (i / STRANDS) * Math.PI + 0.35 * Math.sin(i * 1.7)
    const yaw = i * GOLDEN + t * (0.3 + 0.05 * (i % 3))
    const cosT = Math.cos(tilt)
    const sinT = Math.sin(tilt)
    const cosY = Math.cos(yaw)
    const sinY = Math.sin(yaw)
    const points: [number, number, number][] = []
    for (let k = 0; k <= steps; k++) {
      const a = (k / steps) * Math.PI * 2
      // Several out-of-step ripples make each strand a loose wisp of energy rather than a clean ring.
      const r =
        1 +
        0.045 * Math.sin(3 * a + i * 1.3 + t * 1.1) +
        0.025 * Math.sin(5 * a - i + t * 0.7) +
        0.012 * Math.sin(9 * a + i * 2.1 - t * 1.6)
      const x = Math.cos(a) * r
      const y0 = Math.sin(a) * r
      // Tilt around the horizontal axis, then turn around the vertical axis.
      const y = y0 * cosT
      const z0 = y0 * sinT
      points.push([x * cosY + z0 * sinY, y, -x * sinY + z0 * cosY])
    }
    strands.push({ points, hue: 188 + ((i * 37) % 36) })
  }
  return strands
}

// How bright a point is: strands in front glow, strands behind the sphere fade to a whisper.
export const depthAlpha = (z: number): number => 0.12 + 0.88 * Math.pow((z + 1) / 2, 1.6)
