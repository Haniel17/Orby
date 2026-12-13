'use client'

import { useEffect, useRef } from 'react'
import { depthAlpha, orbStrands } from '@/lib/orb'

const BUCKETS = 4 // strands are stroked in four depth bands, so each frame is a few dozen strokes, not hundreds

// Draws one frame. The canvas is already scaled for the screen's pixel density.
function drawOrb(ctx: CanvasRenderingContext2D, size: number, t: number, glow: number) {
  ctx.clearRect(0, 0, size, size)
  const c = size / 2
  const r = size * 0.4

  // A faint blue core, so the orb reads as a lit sphere and not only lines.
  const core = ctx.createRadialGradient(c, c, 0, c, c, r * 1.25)
  core.addColorStop(0, `rgba(56, 189, 248, ${0.22 * glow})`)
  core.addColorStop(0.6, `rgba(37, 99, 235, ${0.07 * glow})`)
  core.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = core
  ctx.fillRect(0, 0, size, size)

  ctx.globalCompositeOperation = 'lighter' // overlapping strands add up to hot white, like light
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const lineScale = Math.max(0.6, size / 120)
  for (const s of orbStrands(t, size < 64 ? 40 : 72)) {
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
      const a = depthAlpha(((b + 0.5) / BUCKETS) * 2 - 1) * glow
      ctx.strokeStyle = `hsla(${s.hue}, 100%, 62%, ${a * 0.32})`
      ctx.lineWidth = 3.5 * lineScale
      ctx.stroke(p)
      ctx.strokeStyle = `hsla(${s.hue}, 100%, ${72 + 18 * a}%, ${a})`
      ctx.lineWidth = 0.8 * lineScale
      ctx.stroke(p)
    })
  }
  ctx.globalCompositeOperation = 'source-over'
}

// Orby's logo: a dark disc holding the animated orb. Reduced motion shows a still frame.
export function Orb({ size, className = '', label }: { size: number; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx.scale(dpr, dpr)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      drawOrb(ctx, size, 4 + (now - start) / 1000, 1)
      frame = requestAnimationFrame(tick)
    }
    // The first frame is drawn at once, so the orb is never blank (a background tab may hold animation frames back).
    drawOrb(ctx, size, 4, 1)
    if (!still) frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [size])

  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#03060c] shadow-[0_0_0_1px_rgba(56,189,248,0.18),0_0_24px_-6px_rgba(56,189,248,0.55)] ${className}`}
      style={{ width: size, height: size }}
    >
      <canvas ref={ref} style={{ width: size, height: size }} />
    </span>
  )
}
