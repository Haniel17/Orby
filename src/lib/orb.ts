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

// One frame as SVG paths on a 100×100 box: each strand split into four depth bands (alpha a), so the still orb
// matches the animated one. Used by the server-rendered first frame and the app icons.
export function orbPaths(t: number, steps = 72, r = 40): { d: string; a: number; hue: number }[] {
  const out: { d: string; a: number; hue: number }[] = []
  for (const s of orbStrands(t, steps)) {
    const bands: string[][] = [[], [], [], []]
    for (let k = 1; k < s.points.length; k++) {
      const [x0, y0, z0] = s.points[k - 1]
      const [x1, y1, z1] = s.points[k]
      const b = Math.max(0, Math.min(3, Math.floor((((z0 + z1) / 2 + 1) / 2) * 4)))
      bands[b].push(`M${(50 + x0 * r).toFixed(2)} ${(50 + y0 * r).toFixed(2)}L${(50 + x1 * r).toFixed(2)} ${(50 + y1 * r).toFixed(2)}`)
    }
    bands.forEach((parts, b) => {
      if (parts.length) out.push({ d: parts.join(''), a: depthAlpha(((b + 0.5) / 4) * 2 - 1), hue: s.hue })
    })
  }
  return out
}

const BUCKETS = 4 // strands are stroked in four depth bands, so each frame is a few dozen strokes, not hundreds
const SPARKS = 2 // bright points riding each strand, for the orb's particle shimmer

// Draws one frame. The canvas is already scaled for the screen's pixel density.
export function drawOrb(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, size: number, t: number) {
  ctx.clearRect(0, 0, size, size)
  const c = size / 2
  const r = size * 0.4

  // A faint blue core, so the orb reads as a lit sphere and not only lines.
  const core = ctx.createRadialGradient(c, c, 0, c, c, r * 1.25)
  core.addColorStop(0, `rgba(56, 189, 248, ${(0.2 + 0.05 * Math.sin(t * 1.3)).toFixed(3)})`)
  core.addColorStop(0.6, 'rgba(37, 99, 235, 0.07)')
  core.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = core
  ctx.fillRect(0, 0, size, size)

  ctx.globalCompositeOperation = 'lighter' // overlapping strands add up to hot white, like light
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const lineScale = Math.max(0.6, size / 120)
  const strands = orbStrands(t, size < 64 ? 40 : 72)
  strands.forEach((s, i) => {
    const paths = Array.from({ length: BUCKETS }, () => new Path2D())
    for (let k = 1; k < s.points.length; k++) {
      const [x0, y0, z0] = s.points[k - 1]
      const [x1, y1, z1] = s.points[k]
      // The wobble can push depth a little past ±1, so the band is clamped at both ends.
      const b = Math.max(0, Math.min(BUCKETS - 1, Math.floor((((z0 + z1) / 2 + 1) / 2) * BUCKETS)))
      paths[b].moveTo(c + x0 * r, c + y0 * r)
      paths[b].lineTo(c + x1 * r, c + y1 * r)
    }
    paths.forEach((p, b) => {
      const a = depthAlpha(((b + 0.5) / BUCKETS) * 2 - 1)
      ctx.strokeStyle = `hsla(${s.hue}, 100%, 62%, ${a * 0.32})`
      ctx.lineWidth = 3.5 * lineScale
      ctx.stroke(p)
      ctx.strokeStyle = `hsla(${s.hue}, 100%, ${72 + 18 * a}%, ${a})`
      ctx.lineWidth = 0.8 * lineScale
      ctx.stroke(p)
    })
    // Sparks glide along the strand at their own pace; brighter in front, dim behind. Too small to see on tiny orbs.
    if (size < 64) return
    const n = s.points.length - 1
    for (let j = 0; j < SPARKS; j++) {
      const phase = (((t * (0.08 + 0.03 * j) + i * 0.137 + j * 0.5) % 1) + 1) % 1
      const [x, y, z] = s.points[Math.floor(phase * n)]
      const a = depthAlpha(z)
      ctx.fillStyle = `hsla(${s.hue}, 100%, 88%, ${a})`
      ctx.beginPath()
      ctx.arc(c + x * r, c + y * r, (0.9 + 1.3 * a) * lineScale, 0, Math.PI * 2)
      ctx.fill()
    }
  })
  ctx.globalCompositeOperation = 'source-over'
}
