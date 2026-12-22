'use client'

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { ChevronLeft, Maximize, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import { AddBox, Field, type Notify } from '@/components/orbit-parts'
import { focusRing } from '@/components/plans-screens'
import { changeIdea, EMPTY_ORBIT, IDEAS_MAX, mapBox, mapSpots, pathTo, type Idea, type Spot } from '@/lib/orbit'
import { newId, useOrby } from '@/lib/store'

const ROOT = 'root'
const FRESH = { x: 0, y: 0, k: 1 }
const zoomed = (k: number) => Math.min(3, Math.max(0.5, k))

// The idea map. The middle is one idea; tapping another glides it there and opens its branches. Drag to look around,
// pinch or use the buttons to zoom. Naming, adding and removing are plain fields under the map.
export function OrbitMap({ notify }: { notify: Notify }) {
  const { state, changeOrbit } = useOrby()
  const o = state.orbit ?? EMPTY_ORBIT
  const first = state.profile.name.trim().split(/\s+/)[0]
  const focus = o.focus || (first ? `${first}'s focus` : 'My focus')
  const [openId, setOpenId] = useState<string | null>(null)
  const path = openId ? pathTo(o.ideas, openId) : []
  const open = path.at(-1)

  const stage = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState(FRESH)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const seen = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    seen.observe(el)
    // A trackpad pinch arrives as a wheel with ctrl held; plain scrolling is left to the page.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      setView(v => ({ ...v, k: zoomed(v.k * Math.exp(-e.deltaY / 120)) }))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      seen.disconnect()
      el.removeEventListener('wheel', wheel)
    }
  }, [])

  const narrow = size.w < 720
  const spots = mapSpots({ id: ROOT, title: focus }, o.ideas, open, narrow)
  const at = new Map(spots.map(s => [s.id, s]))
  const box = mapBox(spots)
  const fit = Math.min(1.15, (size.w - 24) / (box.x1 - box.x0), (size.h - 40) / (box.y1 - box.y0))
  const k = fit * view.k
  const camera = `translate(${size.w / 2 + view.x - ((box.x0 + box.x1) / 2) * k}px, ${size.h / 2 + view.y - ((box.y0 + box.y1) / 2) * k}px) scale(${k})`

  // Bubbles that leave with a move stay a moment to fade out.
  const [gone, setGone] = useState<Spot[]>([])
  const go = (id: string | null) => {
    setGone(spots)
    setTimeout(() => setGone([]), 260)
    setOpenId(id)
    setView(FRESH)
  }

  // One finger or the mouse moves the map; two pinch it. A press that moved is not a tap on the bubble under it.
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(false)
  const down = (e: PointerEvent) => {
    if (fingers.current.size === 0) moved.current = false
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const was = fingers.current.get(e.pointerId)
    if (!was) return
    const next = { x: e.clientX, y: e.clientY }
    const dx = next.x - was.x
    const dy = next.y - was.y
    if (!moved.current && Math.hypot(dx, dy) < 6) return
    // One finger going up or down scrolls the page (touch-pan-y); the map takes sideways drags and pinches.
    if (!moved.current && e.pointerType === 'touch' && fingers.current.size === 1 && Math.abs(dy) > Math.abs(dx)) return
    if (!moved.current) {
      moved.current = true
      setHeld(true)
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1]
    fingers.current.set(e.pointerId, next)
    const spread = other ? Math.hypot(next.x - other.x, next.y - other.y) / Math.max(1, Math.hypot(was.x - other.x, was.y - other.y)) : 1
    setView(v => ({ x: v.x + dx / fingers.current.size, y: v.y + dy / fingers.current.size, k: zoomed(v.k * spread) }))
  }
  const up = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId)
    if (fingers.current.size === 0) setHeld(false)
  }

  const add = (title: string) => {
    const idea: Idea = { id: newId(), title }
    changeOrbit(x => ({
      ...x,
      ideas: open ? changeIdea(x.ideas, open.id, i => ({ ...i, kids: [...(i.kids ?? []), idea] })) : [...x.ideas, idea],
    }))
  }
  const rename = (title: string) =>
    changeOrbit(x =>
      open ? (title ? { ...x, ideas: changeIdea(x.ideas, open.id, i => ({ ...i, title })) } : x) : { ...x, focus: title || undefined },
    )
  const remove = () => {
    if (!open) return
    const was = o.ideas
    go(path.at(-2)?.id ?? null)
    changeOrbit(x => ({ ...x, ideas: changeIdea(x.ideas, open.id, () => null) }))
    notify(`Removed ${open.title}`, () => changeOrbit(x => ({ ...x, ideas: was })))
  }

  const tool = `grid size-11 place-items-center rounded-full bg-surface text-text ${focusRing}`
  return (
    <section aria-label="Your map" className="flex min-w-0 flex-col overflow-hidden rounded-card bg-surface">
      <div
        ref={stage}
        data-own-touch=""
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={e => {
          if (!moved.current) return
          e.stopPropagation()
          e.preventDefault()
        }}
        className="relative h-[min(27rem,56dvh)] touch-pan-y overflow-hidden bg-surface-2 bg-[radial-gradient(circle,var(--border)_1.5px,transparent_1.5px)] bg-size-[22px_22px] select-none md:h-[27rem]"
        style={{ cursor: held ? 'grabbing' : 'grab' }}
      >
        {size.w > 0 && (
          <div
            className={`absolute top-0 left-0 origin-top-left ${held ? '' : 'transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]'}`}
            style={{ transform: camera }}
          >
            <svg width="1" height="1" className="absolute overflow-visible text-text" aria-hidden="true">
              {spots.map((s, i) => {
                const p = s.from && at.get(s.from)
                if (!p) return null
                const key = `${p.id}-${s.id}`
                if (s.kind === 'idea')
                  return (
                    <path
                      key={key}
                      d={`M${p.x} ${p.y}L${s.x} ${s.y}`}
                      stroke="currentColor"
                      strokeOpacity="0.45"
                      strokeWidth="2"
                      className="edge-dash"
                    />
                  )
                // On a phone the branches hang from one trunk; wider, each curves out from its side.
                const trunk = narrow && s.kind === 'kid'
                const mid = (p.x + s.x) / 2
                return (
                  <path
                    key={key}
                    d={trunk ? `M0 0C${s.x} 30 ${s.x} 40 ${s.x} ${s.y}` : `M${p.x} ${p.y}C${mid} ${p.y} ${mid} ${s.y} ${s.x} ${s.y}`}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.4"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    pathLength={1}
                    className="edge-draw"
                    style={{ '--wait': `${120 + i * 40}ms` } as CSSProperties}
                  />
                )
              })}
            </svg>
            {[...spots, ...gone.filter(g => !at.has(g.id))].map((s, i) => {
              const from = (s.from && at.get(s.from)) || { x: 0, y: 0 }
              const left = !at.has(s.id)
              const bubble = s.r !== undefined
              const tone =
                s.kind === 'centre'
                  ? 'glow z-10 bg-pastel-3 text-on-pastel'
                  : s.kind === 'idea'
                    ? ['bg-pastel-1 text-on-pastel', 'bg-pastel-2 text-on-pastel', 'bg-surface text-text'][i % 3]
                    : s.kind === 'kid'
                      ? 'bg-text text-bg'
                      : 'bg-surface text-text'
              return (
                <button
                  key={s.id}
                  type="button"
                  inert={left}
                  aria-label={s.kind === 'centre' ? `${s.title}, in the middle` : `Open ${s.title}`}
                  onClick={() => (s.kind === 'centre' ? go(path.at(-2)?.id ?? null) : go(s.id))}
                  className={`spot grid place-items-center text-center font-semibold ${tone} ${bubble ? 'bubble rounded-full p-2' : 'rounded-pill px-4'} ${
                    left ? 'spot-gone' : ''
                  } focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`}
                  style={
                    {
                      '--x': s.x,
                      '--y': s.y,
                      '--fx': from.x,
                      '--fy': from.y,
                      '--wait': s.kind === 'centre' ? '0ms' : `${90 + i * 55}ms`,
                      width: s.r ? s.r * 2 : s.w,
                      height: s.r ? s.r * 2 : 44,
                    } as CSSProperties
                  }
                >
                  <span
                    translate="no"
                    className={
                      s.kind === 'centre'
                        ? 'line-clamp-3 text-base leading-tight wrap-anywhere'
                        : bubble
                          ? 'line-clamp-3 text-xs leading-tight wrap-anywhere md:text-sm'
                          : 'w-full truncate text-sm'
                    }
                  >
                    {s.title}
                  </span>
                  {s.more > 0 && (
                    <span
                      className="absolute -top-1 -right-1 grid size-6 place-items-center rounded-full bg-text text-xs font-bold text-bg"
                      title={`${s.more} inside`}
                    >
                      {s.more}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
        {o.ideas.length === 0 && (
          <p className="pointer-events-none absolute inset-x-6 bottom-6 text-center text-sm text-muted">
            Add an idea below and it springs out from the middle.
          </p>
        )}
        {open && (
          <button
            type="button"
            onClick={() => go(path.at(-2)?.id ?? null)}
            className={`absolute top-3 left-3 inline-flex h-11 max-w-[60%] items-center gap-1 rounded-pill bg-surface pr-4 pl-2 text-sm font-semibold text-text ${focusRing}`}
          >
            <ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
            <span translate="no" className="truncate">
              {path.at(-2)?.title ?? focus}
            </span>
          </button>
        )}
        <div className="absolute top-3 right-3 flex flex-col gap-2">
          <button type="button" aria-label="Zoom in" onClick={() => setView(v => ({ ...v, k: zoomed(v.k * 1.3) }))} className={tool}>
            <ZoomIn aria-hidden="true" className="size-4" />
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => setView(v => ({ ...v, k: zoomed(v.k / 1.3) }))} className={tool}>
            <ZoomOut aria-hidden="true" className="size-4" />
          </button>
          {view !== FRESH && (
            <button type="button" aria-label="Fit the map" onClick={() => setView(FRESH)} className={tool}>
              <Maximize aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 p-4 text-text md:flex-row md:px-5 md:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Field
            label={open ? 'Name of this idea' : 'Name of the middle'}
            value={open ? open.title : focus}
            placeholder="Name"
            onSave={rename}
            className="h-11 flex-1 border-b border-border text-lg font-semibold focus:border-text"
          />
          {open && (
            <button
              type="button"
              aria-label={`Remove ${open.title} and its branches`}
              onClick={remove}
              className={`grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-danger ${focusRing}`}
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>
        {open || o.ideas.length < IDEAS_MAX ? (
          <AddBox
            key={open?.id ?? ROOT}
            label={open ? 'Add a branch' : 'Add an idea'}
            placeholder={open ? 'Add a branch' : 'Add an idea'}
            onAdd={add}
          />
        ) : (
          <p className="flex-1 text-sm text-muted">Eight ideas is a full map. Tap one to go deeper.</p>
        )}
      </div>
    </section>
  )
}
