'use client'

import { useEffect, useRef, useState } from 'react'
import { drawOrb, orbPaths } from '@/lib/orb'

const START = 4 // seconds into the orb's motion: the still frame and the canvas's first frame are this same moment

// The still frame, worked out once: it is in the server HTML, so the orb is there from the very first paint.
const STILL = orbPaths(START)

const workers = new WeakMap<HTMLCanvasElement, Worker>()

// Orby's logo: a dark disc holding the animated orb. Reduced motion keeps the still frame.
export function Orb({ size, className = '', label }: { size: number; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)

    // Big orbs (the opening) draw in a worker, so they stay smooth while the app is busy loading. A canvas can be handed
    // over only once, so a remount on the same canvas (React's dev double run) reuses its worker.
    if (size >= 64 && 'transferControlToOffscreen' in canvas) {
      let worker = workers.get(canvas)
      if (!worker) {
        worker = new Worker(new URL('../lib/orb-worker.ts', import.meta.url))
        const offscreen = canvas.transferControlToOffscreen()
        worker.postMessage({ canvas: offscreen, size, dpr, startAt: performance.timeOrigin + performance.now(), t0: START }, [offscreen])
        workers.set(canvas, worker)
      }
      worker.onmessage = () => setLive(true)
      // shortcut: a worker that never answers leaves the still orb showing, which is the reduced-motion look anyway.
      return () => {
        setTimeout(() => {
          if (canvas.isConnected) return
          workers.get(canvas)?.terminate()
          workers.delete(canvas)
        }, 0)
      }
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return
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
