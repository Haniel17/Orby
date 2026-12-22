'use client'

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { minuteSpan, type PlanItem } from '@/lib/planner'

// Moving a plan by hand. A mouse drags straight away; a finger holds a moment first, so scrolling still works. Every
// place a plan can land carries data-day; one with hours also carries data-from (first hour) and data-hour (px each),
// and one without keeps the plan's own time.
interface Drag {
  item: PlanItem
  iso: string | null
  start: number // minutes
  minutes: number // how long it runs
  timed: boolean // over a column with hours
  box: { left: number; top: number; width: number; height: number }
}
const SNAP = 15
const HOLD_MS = 320
const EDGE = 96
const pad = (n: number) => String(n).padStart(2, '0')
export const clockText = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`

const DragContext = createContext<{ drag: Drag | null; grab(e: PointerEvent<HTMLElement>, item: PlanItem): void }>({
  drag: null,
  grab() {},
})
export const usePlanDrag = () => useContext(DragContext)

export function PlanDrag({ onMove, children }: { onMove(item: PlanItem, iso: string, start: number): void; children: ReactNode }) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const live = useRef(false)
  const stop = useRef<(() => void) | null>(null)

  // Registered up front: phones ignore a scroll blocker added once the touch has begun.
  useEffect(() => {
    const block = (e: TouchEvent) => {
      if (!live.current) return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('touchmove', block, { passive: false, capture: true })
    return () => {
      window.removeEventListener('touchmove', block, { capture: true })
      stop.current?.()
    }
  }, [])

  const grab = (e: PointerEvent<HTMLElement>, item: PlanItem) => {
    if (e.button !== 0 || !e.isPrimary || item.start === undefined) return
    const box = e.currentTarget.getBoundingClientRect()
    const from = { x: e.clientX, y: e.clientY }
    const span = minuteSpan({ start: item.start, end: item.end })
    const minutes = span.end - span.start
    const touch = e.pointerType !== 'mouse'
    let at = from
    let frame = 0
    let now: Drag | null = null

    const place = () => {
      if (at.y < EDGE) scrollBy(0, -10)
      else if (at.y > innerHeight - EDGE) scrollBy(0, 10)
      const top = at.y - (from.y - box.top)
      const spot = document.elementFromPoint(at.x, at.y)?.closest<HTMLElement>('[data-day]')
      const hour = Number(spot?.dataset.hour ?? 0)
      const raw = hour ? ((top - spot!.getBoundingClientRect().top) / hour) * 60 + Number(spot!.dataset.from) * 60 : span.start
      const last = Math.floor((1439 - minutes) / SNAP) * SNAP
      const next: Drag = {
        item,
        iso: spot?.dataset.day ?? null,
        start: hour ? Math.max(0, Math.min(last, Math.round(raw / SNAP) * SNAP)) : span.start,
        minutes,
        timed: hour > 0,
        box: { left: at.x - (from.x - box.left), top, width: box.width, height: box.height },
      }
      // Only a real change draws again; this runs every frame so the page can scroll under a still finger.
      if (!now || now.box.left !== next.box.left || now.box.top !== next.box.top || now.iso !== next.iso || now.start !== next.start)
        setDrag(next)
      now = next
      frame = requestAnimationFrame(place)
    }
    const begin = () => {
      live.current = true
      navigator.vibrate?.(8)
      place()
    }
    const hold = touch ? setTimeout(begin, HOLD_MS) : undefined
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      const far = Math.hypot(ev.clientX - from.x, ev.clientY - from.y)
      at = { x: ev.clientX, y: ev.clientY }
      if (live.current) return
      if (touch && far > 8) end()
      else if (!touch && far > 5) begin()
    }
    const end = () => {
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end)
      window.removeEventListener('keydown', key)
      window.removeEventListener('contextmenu', menu)
      live.current = false
      stop.current = null
      setDrag(null)
    }
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      if (live.current) {
        // Where it was let go, not where the last frame drew it.
        at = { x: ev.clientX, y: ev.clientY }
        cancelAnimationFrame(frame)
        place()
      }
      const landed = live.current ? now : null
      if (live.current) {
        // The click that follows a drop is not a tap on the plan.
        const eat = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault())
        window.addEventListener('click', eat, { capture: true, once: true })
        setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 50)
      }
      end()
      if (landed?.iso) onMove(item, landed.iso, landed.start)
    }
    const key = (k: KeyboardEvent) => k.key === 'Escape' && end()
    const menu = (c: Event) => touch && c.preventDefault()
    stop.current?.()
    stop.current = end
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end)
    window.addEventListener('keydown', key)
    window.addEventListener('contextmenu', menu)
  }

  return (
    <DragContext value={{ drag, grab }}>
      {children}
      {drag &&
        createPortal(
          <div aria-hidden="true" className="plan-lift pointer-events-none fixed z-60" style={drag.box}>
            <div
              translate="no"
              className="size-full overflow-hidden rounded-2xl bg-pastel-1 px-3 py-2 text-sm leading-tight font-semibold text-on-pastel"
            >
              {drag.item.title}
            </div>
            {drag.iso && (
              <span className="absolute -top-3 left-3 rounded-pill bg-text px-2.5 py-0.5 text-xs font-bold text-bg tabular-nums">
                {clockText(drag.start)}
              </span>
            )}
          </div>,
          document.body,
        )}
    </DragContext>
  )
}

// The dashed outline where the plan would land in this day's column.
export function DropMark({ iso, fromH, hourPx }: { iso: string; fromH: number; hourPx: number }) {
  const { drag } = usePlanDrag()
  if (!drag?.timed || drag.iso !== iso) return null
  const style: CSSProperties = {
    top: ((drag.start - fromH * 60) / 60) * hourPx + 2,
    height: Math.max(40, (drag.minutes / 60) * hourPx - 4),
  }
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0.5 z-10 rounded-2xl border-2 border-dashed border-text/60 bg-text/5 transition-[top] duration-100 ease-out"
      style={style}
    />
  )
}
