// Draws the orb off the main thread, so it keeps turning smoothly while the app loads and renders underneath.
// Started by components/orb.tsx with the canvas handed over as an OffscreenCanvas.
import { drawOrb } from './orb'

type Start = { canvas: OffscreenCanvas; size: number; dpr: number; startAt: number; t0: number }

// rAF exists in workers on current browsers; a ~60 fps timer covers the rest.
const nextFrame = (cb: () => void) =>
  typeof self.requestAnimationFrame === 'function' ? self.requestAnimationFrame(cb) : setTimeout(cb, 16)

self.onmessage = (e: MessageEvent<Start>) => {
  const { canvas, size, dpr, startAt, t0 } = e.data
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.width = Math.round(size * dpr)
  canvas.height = Math.round(size * dpr)
  ctx.scale(dpr, dpr)
  // startAt is wall-clock (timeOrigin + now) from the page, so the worker's clock lines up with it.
  const tick = () => {
    drawOrb(ctx, size, t0 + (performance.timeOrigin + performance.now() - startAt) / 1000)
    nextFrame(tick)
  }
  drawOrb(ctx, size, t0)
  self.postMessage('ready')
  nextFrame(tick)
}
