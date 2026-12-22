'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Mark } from '@/components/mark'
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  ChartLine,
  Gauge,
  Gift,
  House,
  LayoutGrid,
  ListChecks,
  Orbit,
  Menu,
  Puzzle,
  Receipt,
  Repeat,
  Settings,
  Target,
  Trophy,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { FINANCE_SECTIONS } from '@/components/finance-tabs'
import { dragPage, releasePage, slideNext } from '@/components/page-transition'
import { localToday } from '@/lib/money'
import { useOrbyOptional } from '@/lib/store'
import type { ModuleKey } from '@/lib/sample-data'

// `full` is the page's whole name, shown when the side rail opens; the phone bar keeps the short label.
type Item = { href: string; label: string; full?: string; Icon: LucideIcon; module?: ModuleKey }

// Module routes drop out of the bar when their module is off; the data stays.
const MAIN: Item[] = [
  { href: '/finance', label: 'Finance', Icon: Wallet },
  { href: '/planner', label: 'Planner', Icon: CalendarDays, module: 'planner' },
  { href: '/home', label: 'Home', Icon: House },
  { href: '/investments', label: 'Invest', full: 'Investments', Icon: ChartLine, module: 'investments' },
]
// On phones these live in the pull-out menu; from 768px they are on the page behind the rail's Menu button.
const MORE: Item[] = [
  { href: '/orbit', label: 'Orbit', Icon: Orbit, module: 'orbit' },
  { href: '/tasks', label: 'Tasks', Icon: ListChecks, module: 'tasks' },
  { href: '/fitness', label: 'Fitness', Icon: Activity, module: 'fitness' },
  { href: '/wishlist', label: 'Wishlist', Icon: Gift, module: 'wishlist' },
  { href: '/play', label: 'Trail', Icon: Puzzle, module: 'trail' },
  { href: '/leaderboard', label: 'Leaderboard', Icon: Trophy },
  { href: '/menu', label: 'Settings', Icon: Settings },
]
// The rail's last button (modules-screen.tsx). It stays lit on every page reached from there.
const RAIL_MENU: Item = { href: '/modules', label: 'Menu', Icon: LayoutGrid }

// A touch on a field, an open sheet or a strip that scrolls sideways (the account cards) belongs to that, not to swiping pages.
function sideways(el: Element | null): boolean {
  if (el?.closest('input, textarea, select, [role=slider], dialog, [role=dialog], [aria-modal=true], [data-own-touch]')) return true
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`)
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
// Frosted glass for the phone bar: see-through, blurred, a bright top edge and a soft shadow so it floats.
const glass =
  'border border-border bg-surface-2/75 backdrop-blur-xl backdrop-saturate-150 shadow-[0_12px_32px_-12px_rgb(0_0_0/0.35),inset_0_1px_0_rgb(255_255_255/0.35)]'
// The rail's open/close curve; the labels share it so everything moves as one.
const ease = 'md:ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
const itemClass = [
  'flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[0.6875rem] font-medium transition-colors',
  focusRing,
  'md:h-12 md:min-h-0 md:flex-row md:justify-start md:gap-1 md:overflow-hidden md:rounded-full md:p-0 md:text-[0.9375rem] md:duration-300',
].join(' ')

// Labels sit hidden beside the icon and fade in as the rail opens, a beat after it starts moving. Keyboard focus
// (:focus-visible) opens the rail too; a mouse click does not, so the rail closes once the pointer leaves.
const labelClass = `md:whitespace-nowrap md:opacity-0 md:-translate-x-2 md:transition-[opacity,translate] md:duration-300 ${ease} md:group-hover/nav:translate-x-0 md:group-hover/nav:opacity-100 md:group-hover/nav:delay-150 md:group-has-[:focus-visible]/nav:translate-x-0 md:group-has-[:focus-visible]/nav:opacity-100`

// Side rail item (768px+): the button fills black when active, a circle when closed and a pill when open.
function ItemBody({ Icon, label, full, active }: { Icon: LucideIcon; label: string; full?: string; active: boolean }) {
  return (
    <>
      <span className="grid size-12 shrink-0 place-items-center">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className={`${labelClass} ${active ? 'font-semibold' : ''}`}>{full ?? label}</span>
    </>
  )
}

// Orby's mark (mark.tsx).
export function Logo({ size = 48 }: { size?: number }) {
  return <Mark size={size} />
}

// Phone: a floating glass tab bar plus a round button that pulls out a menu. 768px+: a slim rail of round icon buttons that slides open on hover or keyboard focus to show each page's name.
export function AppNav() {
  const pathname = usePathname()
  // Null until the stored state is read; the nav then shows every item, as before.
  const orby = useOrbyOptional()
  const shown = (i: Item) => i.module === undefined || orby?.state.modules[i.module] !== false
  const main = MAIN.filter(shown)
  const more = MORE.filter(shown)
  const moreActive = more.some(i => isActive(pathname, i.href))
  const [open, setOpen] = useState(false)
  // A tapped tab lights up at once, before its page has arrived; it only counts while still on the page it was tapped
  // from, so it lapses by itself once the move happens.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null)
  const current = tapped?.from === pathname ? tapped.href : pathname
  const activeIndex = main.findIndex(i => isActive(current, i.href))
  // A tab to the right of the open one slides its page in from the right, one to the left from the left
  // (page-transition.tsx); the order is the bar's, then the Menu page and those behind it.
  const order = [...main, RAIL_MENU, ...more].map(i => i.href)
  const go = (href: string) => {
    const here = order.findIndex(h => isActive(pathname, h))
    const to = order.indexOf(href)
    slideNext(here < 0 || to === here ? '' : to > here ? 'nav-forward' : 'nav-back')
    setTapped({ href, from: pathname })
  }

  // Phone: swipe sideways anywhere on a page for the next or previous tab in the bar, sliding the same way.
  const router = useRouter()
  const swipe = useRef({ main, go, open })
  useEffect(() => {
    swipe.current = { main, go, open }
  })
  useEffect(() => {
    // Where the finger went down, whether the move has been taken as a sideways swipe, and its latest speed.
    let s: { x: number; y: number; lx: number; lt: number; v: number; lock: boolean } | null = null
    const neighbour = (dx: number) => {
      const { main } = swipe.current
      const here = main.findIndex(i => isActive(location.pathname, i.href))
      return here < 0 ? undefined : main[here + (dx < 0 ? 1 : -1)]
    }
    const down = (e: TouchEvent) => {
      const t = e.touches[0]
      // Not from the screen's edges (the phone's own back gesture), and not from anything that moves sideways itself.
      s =
        e.touches.length > 1 ||
        swipe.current.open ||
        innerWidth >= 768 ||
        t.clientX < 24 ||
        t.clientX > innerWidth - 24 ||
        sideways(e.target as Element)
          ? null
          : { x: t.clientX, y: t.clientY, lx: t.clientX, lt: e.timeStamp, v: 0, lock: false }
    }
    const move = (e: TouchEvent) => {
      if (!s) return
      const t = e.touches[0]
      const dx = t.clientX - s.x
      const dy = t.clientY - s.y
      if (!s.lock) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
        // Mostly up or down: a scroll, left to the page.
        if (Math.abs(dx) < 1.5 * Math.abs(dy)) return void (s = null)
        s.lock = true
      }
      e.preventDefault()
      s.v = (t.clientX - s.lx) / Math.max(1, e.timeStamp - s.lt)
      s.lx = t.clientX
      s.lt = e.timeStamp
      // Past the first or last tab the page only gives a little, like a rubber band.
      dragPage(neighbour(dx) ? dx : dx * 0.2)
    }
    const up = (e: TouchEvent) => {
      const g = s
      s = null
      if (!g?.lock) return
      const dx = e.changedTouches[0].clientX - g.x
      const to = neighbour(dx)
      // Far enough, or flicked that way.
      const thrown = Math.abs(dx) > innerWidth * 0.3 || (Math.abs(dx) > 40 && Math.sign(g.v) === Math.sign(dx) && Math.abs(g.v) > 0.4)
      if (!to || !thrown) return releasePage('')
      releasePage(dx < 0 ? 'nav-forward' : 'nav-back')
      swipe.current.go(to.href)
      router.push(to.href)
    }
    const cancel = () => {
      if (s?.lock) releasePage('')
      s = null
    }
    document.addEventListener('touchstart', down, { passive: true })
    document.addEventListener('touchmove', move, { passive: false })
    document.addEventListener('touchend', up, { passive: true })
    document.addEventListener('touchcancel', cancel, { passive: true })
    return () => {
      document.removeEventListener('touchstart', down)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', up)
      document.removeEventListener('touchcancel', cancel)
    }
  }, [router])

  const link = ({ href, label, full, Icon }: Item) => {
    const behind = href === RAIL_MENU.href && [...MORE.map(i => i.href), '/profile'].some(h => isActive(current, h))
    const active = isActive(current, href) || behind
    return (
      <Link
        href={href}
        onClick={e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) && go(href)}
        aria-current={isActive(pathname, href) ? 'page' : behind ? 'true' : undefined}
        className={`${itemClass} ${active ? 'text-text md:bg-text md:text-bg' : 'text-muted hover:text-text md:bg-surface md:hover:bg-surface-2'}`}
      >
        <ItemBody Icon={Icon} label={label} full={full} active={active} />
      </Link>
    )
  }

  return (
    <nav
      aria-label="Main"
      className={`group/nav fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:inset-x-auto md:inset-y-0 md:left-0 md:flex md:w-24 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-t-0 md:border-r md:bg-bg md:px-6 md:py-6 md:backdrop-blur-none md:transition-[width,box-shadow] md:duration-300 ${ease} md:hover:w-60 md:hover:shadow-[18px_0_44px_-28px_rgb(0_0_0/0.4)] md:hover:delay-100 md:has-[:focus-visible]:w-60 md:has-[:focus-visible]:shadow-[18px_0_44px_-28px_rgb(0_0_0/0.4)]`}
    >
      <Link href="/home" aria-label="Orby home" className={`hidden items-center gap-1 rounded-full md:flex ${focusRing}`}>
        <span className="shrink-0">
          <Logo />
        </span>
        <span className={`text-xl font-bold tracking-tight ${labelClass}`}>Orby</span>
      </Link>
      {/* Phone: a floating glass capsule of icon tabs, with a raised pill that slides to the open page, and a round
          menu button beside it.  The nav stops short of the screen's edge: Safari colours its toolbar with whatever is
          fixed there, and turned grey from the shadow. */}
      <div className="pointer-events-none flex items-center gap-3 px-4 pt-2 md:hidden">
        <ul
          className={`${glass} pointer-events-auto relative isolate grid h-16 flex-1 rounded-pill p-1.5`}
          style={{ gridTemplateColumns: `repeat(${main.length}, minmax(0, 1fr))` }}
        >
          <li
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-1.5 left-1.5 -z-10 transition-[translate,opacity] duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${
              activeIndex < 0 ? 'opacity-0' : ''
            }`}
            style={{ width: `calc((100% - 0.75rem) / ${main.length})`, translate: `${Math.max(activeIndex, 0) * 100}% 0` }}
          >
            <span
              key={activeIndex}
              className="block size-full animate-[liquid_500ms_cubic-bezier(0.22,1,0.36,1)] rounded-pill bg-surface shadow-[0_6px_16px_-6px_rgb(0_0_0/0.3),inset_0_1px_0_rgb(255_255_255/0.7)] in-[.theme-market]:bg-text/15 dark:bg-text/15 dark:shadow-[0_6px_16px_-6px_rgb(0_0_0/0.6),inset_0_1px_0_rgb(255_255_255/0.12)]"
            />
          </li>
          {main.map(({ href, label, full, Icon }) => {
            const active = isActive(current, href)
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) && go(href)}
                  aria-current={isActive(pathname, href) ? 'page' : undefined}
                  className={`grid size-full place-items-center rounded-pill transition-[color,scale] duration-200 active:scale-90 ${focusRing} ${
                    active ? 'text-text' : 'text-muted hover:text-text'
                  }`}
                >
                  <Icon aria-hidden="true" strokeWidth={active ? 2.25 : 1.75} className="size-6" />
                  <span className="sr-only">{full ?? label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className={`${glass} pointer-events-auto grid size-16 shrink-0 place-items-center rounded-full transition-[color,scale] duration-200 active:scale-90 ${focusRing} ${
            moreActive ? 'text-text' : 'text-muted hover:text-text'
          }`}
        >
          <Menu aria-hidden="true" strokeWidth={moreActive ? 2.25 : 1.75} className="size-6" />
          <span className="sr-only">Menu</span>
        </button>
      </div>

      <ul className="hidden md:my-auto md:flex md:flex-col md:gap-3">
        {/* The rail leads with Home; the phone bar keeps it in the middle, under the thumb. */}
        {[...[...main].sort((a, b) => Number(b.href === '/home') - Number(a.href === '/home')), RAIL_MENU].map(item => (
          <li key={item.href}>{link(item)}</li>
        ))}
      </ul>
      <MoreSheet open={open} onClose={() => setOpen(false)} />
    </nav>
  )
}

type FanLink = { href: string; label: string; Icon: LucideIcon; detail?: string }

const FINANCE_ICON: Record<string, LucideIcon> = {
  '/finance/transactions': Receipt,
  '/finance/budgets': Gauge,
  '/finance/goals': Target,
  '/finance/bills': House,
  '/finance/subscriptions': Repeat,
}

// The phone menu, fanned up out of the menu button like a stack on a desktop dock: the most used items sit nearest the
// thumb, each springs up a beat after the one below and the column bends away from the screen edge as it rises.
// Closing folds them back into the button. Escape, the close button, the dimmed page or a link closes it. Finance
// pages not listed here are a tap away in Finance's own tabs; modules turned off drop out.
function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const orby = useOrbyOptional()
  const modules = orby?.state.modules
  const openTasks = orby?.state.tasks.filter(t => !t.done).length
  const on = (m?: ModuleKey) => m === undefined || modules?.[m] !== false

  // Opening shows the dialog and its CSS fan-out runs. Closing marks it data-closing so the items fold back into the
  // button, and only then really closes it (straight away when the user asks for less motion).
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      // Reopened mid-close: dropping data-closing swaps the fold back to the fan-out.
      delete d.dataset.closing
      if (!d.open) d.showModal()
      return
    }
    if (!d.open || d.dataset.closing !== undefined) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return d.close()
    d.dataset.closing = ''
    const finish = () => {
      delete d.dataset.closing
      d.close()
    }
    const onEnd = (e: AnimationEvent) => {
      if (e.target === d) finish()
    }
    d.addEventListener('animationend', onEnd)
    // shortcut: a fallback in case the browser skips the animation (e.g. tab hidden).
    const timer = window.setTimeout(finish, 500)
    return () => {
      d.removeEventListener('animationend', onEnd)
      window.clearTimeout(timer)
    }
  }, [open])

  // Escape asks to close like the other ways out, so it animates too; 'close' keeps the parent in step if the dialog
  // closes any other way.
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const cancel = (e: Event) => {
      e.preventDefault()
      onClose()
    }
    d.addEventListener('cancel', cancel)
    d.addEventListener('close', onClose)
    return () => {
      d.removeEventListener('cancel', cancel)
      d.removeEventListener('close', onClose)
    }
  }, [onClose])

  // Nearest the button first.
  const items: FanLink[] = [
    { href: '/finance?add=expense', label: 'Add expense', Icon: ArrowUpRight },
    { href: '/finance?add=income', label: 'Add income', Icon: ArrowDownLeft },
    { href: '/finance?add=transfer', label: 'Transfer', Icon: ArrowLeftRight },
    ...(on('orbit') ? [{ href: '/orbit', label: 'Orbit', Icon: Orbit, detail: 'Your day' }] : []),
    ...(on('trail') ? [{ href: '/play', label: 'Trail', Icon: Puzzle, detail: 'Daily puzzle' }] : []),
    { href: '/leaderboard', label: 'Leaderboard', Icon: Trophy },
    ...(on('tasks')
      ? [
          {
            href: '/tasks',
            label: 'Tasks',
            Icon: ListChecks,
            detail: openTasks === undefined ? undefined : openTasks === 0 ? 'All done' : `${openTasks} to do`,
          },
        ]
      : []),
    // The latest weigh-in, or a nudge when today has none.
    ...(on('fitness') ? [{ href: '/fitness', label: 'Fitness', Icon: Activity, detail: weighDetail(orby?.state.weights) }] : []),
    ...(on('wishlist') ? [{ href: '/wishlist', label: 'Wishlist', Icon: Gift, detail: wishDetail(orby?.state.wishlist) }] : []),
    ...FINANCE_SECTIONS.filter(s => FINANCE_ICON[s.href] && on(s.module)).map(s => ({
      href: s.href,
      label: s.label,
      Icon: FINANCE_ICON[s.href],
    })),
    { href: '/menu', label: 'Settings', Icon: Settings },
  ]

  return (
    <dialog
      ref={ref}
      aria-label="Menu"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
      data-menu=""
      className="fan fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent p-0 text-text backdrop:bg-black/35 backdrop:backdrop-blur-[3px] open:backdrop:animate-[fade-in_280ms_ease-out] data-closing:animate-[fan-hold_360ms_linear_forwards] data-closing:backdrop:animate-[fade-out_300ms_ease-in_forwards] md:hidden"
      style={{ '--n': items.length } as React.CSSProperties}
    >
      {/* Sits exactly over the menu button, which turns into this close button. */}
      <button
        type="button"
        onClick={onClose}
        className={`${glass} fan-close fixed right-4 bottom-[max(0.75rem,env(safe-area-inset-bottom))] grid size-16 place-items-center rounded-full text-text transition-transform active:scale-90 ${focusRing}`}
      >
        <X aria-hidden="true" strokeWidth={2} className="size-6" />
        <span className="sr-only">Close menu</span>
      </button>
      <ul className="pointer-events-none">
        {items.map(({ href, label, Icon, detail }, i) => {
          const active = !href.includes('?') && !href.includes('#') && isActive(pathname, href)
          return (
            <li key={href} className="fan-item" style={{ '--i': i } as React.CSSProperties}>
              <Link
                href={href}
                scroll={!href.includes('?')}
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
                className={`pointer-events-auto flex items-center gap-2.5 rounded-pill ${focusRing}`}
              >
                <span className="fan-label rounded-pill px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap">
                  {label}
                  {detail && <span className="font-medium text-muted"> · {detail}</span>}
                </span>
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-full shadow-[0_8px_20px_-8px_rgb(0_0_0/0.45)] ${
                    active ? 'bg-text text-bg' : 'bg-surface text-text'
                  }`}
                >
                  <Icon aria-hidden="true" className="size-5" />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </dialog>
  )
}

export const weighDetail = (ws: { date: string; kg: number }[] | undefined) => {
  if (!ws) return undefined
  const last = ws[ws.length - 1]
  return last?.date === localToday().toISOString().slice(0, 10) ? `${last.kg.toFixed(1)} kg` : 'Log today'
}

export const wishDetail = (ws: { bought?: true }[] | undefined) => {
  const open = ws?.filter(w => !w.bought).length
  return open ? `${open} to buy` : undefined
}
