'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { Trophy, X } from 'lucide-react'
import { focusRing } from '@/components/plans-screens'
import { callBoard, useBoard } from '@/lib/board'
import { CAPS, earned, levelOf, type PointKind } from '@/lib/points'
import { useOrby } from '@/lib/store'
import { trailDay } from '@/lib/trail'

type Burst = { id: number; points: number; x: number; y: number }
type News = { id: number; title: string; detail: string }

const ASKED = 'orby-join-asked'
const PETALS = [0, 1, 2, 3, 4, 5]
const today = () => trailDay(Date.now())

// Finishing anything that pays floats its points up from where it was tapped, on any page. The server does the real
// counting (lib/points-db.ts); a moment later this asks it, and a new level or badge drops in at the top.
export function PointsBurst() {
  const { state, saveNow } = useOrby()
  const board = useBoard()
  const [bursts, setBursts] = useState<Burst[]>([])
  const [news, setNews] = useState<News | null>(null)
  const prev = useRef(state)
  const seen = useRef<{ day: string; keys: Map<string, PointKind> } | null>(null)
  const touch = useRef({ x: 0, y: 0, at: -Infinity })
  const save = useRef(saveNow)
  const known = useRef(board)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    save.current = saveNow
    known.current = board
  })

  useEffect(() => {
    const point = (e: PointerEvent) => (touch.current = { x: e.clientX, y: e.clientY, at: performance.now() })
    const key = () => {
      const r = document.activeElement?.getBoundingClientRect()
      if (r) touch.current = { x: r.left + Math.min(r.width / 2, 120), y: r.top, at: performance.now() }
    }
    const here = (e: Event) => (touch.current = { ...(e as CustomEvent<{ x: number; y: number }>).detail, at: performance.now() })
    addEventListener('orby:here', here)
    addEventListener('pointerup', point, true)
    addEventListener('pointerdown', point, true)
    addEventListener('keydown', key, true)
    return () => {
      removeEventListener('orby:here', here)
      removeEventListener('pointerup', point, true)
      removeEventListener('pointerdown', point, true)
      removeEventListener('keydown', key, true)
      clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    const day = today()
    const before = prev.current
    prev.current = state
    if (seen.current?.day !== day) seen.current = { day, keys: new Map(earned(before, before, day).map(a => [a.key, a.kind])) }
    const keys = seen.current.keys
    const paid = (kind: PointKind) => [...keys.values()].filter(k => k === kind).length
    let points = 0
    for (const a of earned(before, state, day)) {
      if (keys.has(a.key)) continue
      const room = !(a.kind in CAPS) || paid(a.kind) < CAPS[a.kind as keyof typeof CAPS]
      keys.set(a.key, a.kind)
      if (room && a.kind !== 'budget') points += a.points
    }
    // Only for something done here by hand: data arriving from another device or a backup is not cheered.
    const { x, y, at } = touch.current
    if (points === 0 || performance.now() - at > 1500) return
    const burst = { id: performance.now(), points, x: Math.min(innerWidth - 40, Math.max(40, x)), y: Math.max(110, y) }
    requestAnimationFrame(() => setBursts(b => [...b.slice(-3), burst]))
    setTimeout(() => setBursts(b => b.filter(i => i !== burst)), 1500)
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const was = known.current?.me && known.current
      await save.current()
      const now = await callBoard().catch(() => null)
      if (!now) return
      if (!now.me) {
        if (localStorage.getItem(ASKED)) return
        localStorage.setItem(ASKED, '1')
        return setNews({ id: Date.now(), title: 'You just earned points', detail: 'Join the leaderboard and today’s count.' })
      }
      if (!was) return
      const total = (b: typeof now) => b.board.find(r => r.me)?.all ?? 0
      const level = levelOf(total(now))
      const badge = now.me.badges.find(b => b.have >= b.need && (was.me!.badges.find(o => o.id === b.id)?.have ?? 0) < b.need)
      if (level.level > levelOf(total(was)).level)
        setNews({ id: Date.now(), title: `Level ${level.level}: ${level.title}`, detail: 'Your tree just grew.' })
      else if (badge) setNews({ id: Date.now(), title: `New badge: ${badge.label}`, detail: badge.detail })
    }, 2000)
  }, [state])

  useEffect(() => {
    if (!news) return
    const t = setTimeout(() => setNews(null), 7000)
    return () => clearTimeout(t)
  }, [news])

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {bursts.length > 0 && `+${bursts.at(-1)!.points} points`}
      </p>
      {bursts.map(b => (
        // A popover, so it also shows over an open sheet.
        <span
          key={b.id}
          ref={el => {
            if (el && 'showPopover' in el && !el.matches(':popover-open')) el.showPopover()
          }}
          popover="manual"
          aria-hidden="true"
          className="points-burst"
          style={{ left: b.x, top: b.y }}
        >
          {PETALS.map(i => (
            <span key={i} className="points-petal" style={{ '--a': `${i * 60 + 30}deg` } as CSSProperties} />
          ))}
          <span className="points-count">+{b.points}</span>
        </span>
      ))}
      {news && (
        <div
          key={news.id}
          role="status"
          className="notice-drop fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-60 mx-auto flex max-w-md items-center gap-3 rounded-card bg-surface p-3 text-text"
        >
          <span className="notice-ring grid size-11 shrink-0 place-items-center rounded-full bg-pastel-3 text-on-pastel">
            <Trophy aria-hidden="true" className="size-5" />
          </span>
          <Link href="/leaderboard" onClick={() => setNews(null)} className={`min-w-0 flex-1 rounded-lg ${focusRing}`}>
            <span className="block font-semibold">{news.title}</span>
            <span className="block text-sm text-muted">{news.detail}</span>
          </Link>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setNews(null)}
            className={`grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 ${focusRing}`}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </>
  )
}
