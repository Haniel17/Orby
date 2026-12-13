'use client'

import { useEffect, useRef, useState } from 'react'
import { depthAlpha, orbPaths, orbStrands } from '@/lib/orb'

const BUCKETS = 4 // strands are stroked in four depth bands, so each frame is a few dozen strokes, not hundreds
const START = 4 // seconds into the orb's motion: the still frame and the canvas's first frame are this same moment
const SPARKS = 2 // bright points riding each strand, for the orb's particle shimmer

// The still frame, worked out once: it is in the server HTML, so the orb is there from the very first paint.
const STILL = orbPaths(START)

// Draws one frame. The canvas is already scaled for the screen's pixel density.
function drawOrb(ctx: CanvasRenderingContext2D, size: number, t: number) {
  ctx.clearRect(0, 0, size, size)
  const c = size / 2
  const r = size * 0.4

  // A faint blue core, so the orb reads as a lit sphere and not only lines.
  const core = ctx.createRadialGradient(c, c, 0, c, c, r * 1.25)
  core.addColorStop(0, 'rgba(56, 189, 248, 0.22)')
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

// Orby's logo: a dark disc holding the animated orb. Reduced motion keeps the still frame.
export function Orb({ size, className = '', label }: { size: number; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx.scale(dpr, dpr)
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      drawOrb(ctx, size, START + (now - start) / 1000)
      frame = requestAnimationFrame(tick)
    }
    // The canvas's first frame is the same moment as the still frame under it, so the hand-over can't be seen.
    drawOrb(ctx, size, START)
    frame = requestAnimationFrame(now => {
      setLive(true)
      tick(now)
    })
    return () => cancelAnimationFrame(frame)
  }, [size])

  const line = (Math.max(0.6, size / 120) * 100) / size // canvas line widths, in the SVG's 100-unit box
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[#03060c] shadow-[0_0_0_1px_rgba(56,189,248,0.18),0_0_24px_-6px_rgba(56,189,248,0.55)] ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className={`absolute inset-0 size-full transition-opacity duration-500 ${live ? 'opacity-0' : 'opacity-100'}`}
      >
        {STILL.map((p, i) => (
          <path
            key={`g${i}`}
            d={p.d}
            fill="none"
            stroke={`hsla(${p.hue},100%,62%,${(p.a * 0.32).toFixed(3)})`}
            strokeWidth={3.5 * line}
            strokeLinecap="round"
          />
        ))}
        {STILL.map((p, i) => (
          <path
            key={`c${i}`}
            d={p.d}
            fill="none"
            stroke={`hsla(${p.hue},100%,${Math.round(72 + 18 * p.a)}%,${p.a.toFixed(3)})`}
            strokeWidth={0.8 * line}
            strokeLinecap="round"
          />
        ))}
      </svg>
      <canvas
        ref={ref}
        className={`relative transition-opacity duration-500 ${live ? 'opacity-100' : 'opacity-0'}`}
        style={{ width: size, height: size }}
      />
    </span>
  )
}
