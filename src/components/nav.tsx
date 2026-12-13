'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Orb } from '@/components/orb'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  ChartLine,
  ChevronRight,
  ChartPie,
  Clock,
  CreditCard,
  HandCoins,
  Gauge,
  House,
  Landmark,
  ListChecks,
  Menu,
  Plus,
  Receipt,
  Repeat,
  Settings,
  Target,
  ToggleRight,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { FINANCE_SECTIONS } from '@/components/finance-tabs'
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
// On phones these live in the pull-out menu; from 768px they sit in the side menu.
const MORE: Item[] = [
  { href: '/tasks', label: 'Tasks', Icon: ListChecks, module: 'tasks' },
  { href: '/menu', label: 'Settings', Icon: Settings },
]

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

// Orby's mark: the animated orb (orb.tsx).
export function Logo({ size = 48 }: { size?: number }) {
  return <Orb size={size} />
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
  const activeIndex = main.findIndex(i => isActive(pathname, i.href))

  const link = ({ href, label, full, Icon }: Item) => {
    const active = isActive(pathname, href)
    return (
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`${itemClass} ${active ? 'text-text md:bg-text md:text-bg' : 'text-muted hover:text-text md:bg-surface md:hover:bg-surface-2'}`}
      >
        <ItemBody Icon={Icon} label={label} full={full} active={active} />
      </Link>
    )
  }

  return (
    <nav
      aria-label="Main"
      className={`group/nav fixed inset-x-0 bottom-0 z-40 md:inset-x-auto md:inset-y-0 md:left-0 md:flex md:w-24 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-t-0 md:border-r md:bg-bg md:px-6 md:py-6 md:backdrop-blur-none md:transition-[width] md:duration-300 ${ease} md:hover:w-60 md:hover:delay-100 md:has-[:focus-visible]:w-60`}
    >
      <Link href="/home" aria-label="Orby home" className={`hidden items-center gap-1 rounded-full md:flex ${focusRing}`}>
        <span className="shrink-0">
          <Logo />
        </span>
        <span className={`text-xl font-bold tracking-tight ${labelClass}`}>Orby</span>
      </Link>
      {/* Phone: a floating glass capsule of icon tabs, with a raised pill that slides to the open page, and a round
          menu button beside it. */}
      <div className="pointer-events-none flex items-center gap-3 px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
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
            const active = isActive(pathname, href)
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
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
        {[...main, ...more.filter(i => i.href !== '/menu')].map(item => (
          <li key={item.href}>{link(item)}</li>
        ))}
      </ul>
      <ul className="hidden border-t border-border pt-5 md:block">
        {MORE.filter(i => i.href === '/menu').map(item => (
          <li key={item.href}>{link(item)}</li>
        ))}
      </ul>
      <MoreSheet open={open} onClose={() => setOpen(false)} />
    </nav>
  )
}

type SheetLink = { href: string; label: string; Icon: LucideIcon; detail?: string }
type SheetGroup = { title: string; links: SheetLink[] }

const FINANCE_ICON: Record<string, LucideIcon> = {
  '/finance/transactions': Receipt,
  '/finance/analytics': ChartPie,
  '/finance/accounts': CreditCard,
  '/finance/budgets': Gauge,
  '/finance/goals': Target,
  '/finance/bills': House,
  '/finance/subscriptions': Repeat,
  '/finance/debts': HandCoins,
  '/finance/deposits': Landmark,
}

// The phone's pull-out menu: a bottom sheet over the page, closed by Escape, the close button, the backdrop or a link.
// Quick adds first, then every page grouped by what it is for; turned-off modules drop out.
function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const orby = useOrbyOptional()
  const modules = orby?.state.modules
  const openTasks = orby?.state.tasks.filter(t => !t.done).length
  const on = (m?: ModuleKey) => m === undefined || modules?.[m] !== false

  // Opening shows the dialog and its CSS grow-in runs. Closing marks it data-closing so it shrinks back into the button,
  // and only then really closes it (straight away when the user asks for less motion).
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      // Reopened mid-close: dropping data-closing swaps the shrink back to the grow-in.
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
    const timer = window.setTimeout(finish, 400)
    return () => {
      d.removeEventListener('animationend', onEnd)
      window.clearTimeout(timer)
    }
  }, [open])

  // Dragging the top bar down follows the finger; let go past 90px (or with a flick) and the sheet slides away and
  // closes, otherwise it springs back. The close button inside the bar still gets its click.
  const dragRef = useRef<{ y: number; t: number; dy: number } | null>(null)
  const drag = {
    start: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return
      dragRef.current = { y: e.clientY, t: e.timeStamp, dy: 0 }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    move: (e: React.PointerEvent) => {
      const d = ref.current
      const s = dragRef.current
      if (!d || !s) return
      s.dy = Math.max(0, e.clientY - s.y)
      d.style.transition = 'none'
      d.style.transform = `translateY(${s.dy}px)`
    },
    end: (e: React.PointerEvent) => {
      const d = ref.current
      const s = dragRef.current
      dragRef.current = null
      if (!d || !s) return
      const flick = s.dy / Math.max(1, e.timeStamp - s.t) > 0.6
      d.style.transition = 'transform 260ms cubic-bezier(0.22,1,0.36,1)'
      if (s.dy > 90 || (flick && s.dy > 20)) {
        d.style.transform = 'translateY(100%)'
        window.setTimeout(() => {
          d.close()
          d.style.transition = ''
          d.style.transform = ''
        }, 260)
      } else {
        d.style.transform = ''
      }
    },
  }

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

  const quick: SheetLink[] = [
    { href: '/finance?add=expense', label: 'Expense', Icon: ArrowUpRight },
    { href: '/finance?add=income', label: 'Income', Icon: ArrowDownLeft },
    { href: '/finance?add=transfer', label: 'Transfer', Icon: ArrowLeftRight },
  ]
  const groups: SheetGroup[] = [
    {
      title: 'Money',
      links: FINANCE_SECTIONS.filter(s => s.href !== '/finance' && on(s.module)).map(s => ({
        href: s.href,
        label: s.label,
        Icon: FINANCE_ICON[s.href] ?? Wallet,
      })),
    },
    ...(on('investments')
      ? [
          {
            title: 'Investing',
            links: [
              { href: '/investments', label: 'Portfolio', Icon: ChartLine },
              { href: '/investments?add=in-stock', label: 'Add investment', Icon: Plus },
            ],
          },
        ]
      : []),
    {
      title: 'Plan',
      links: [
        ...(on('planner') ? [{ href: '/planner', label: 'Planner', Icon: CalendarDays }] : []),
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
        ...(on('work') ? [{ href: '/menu#work-schedule', label: 'Work schedule', Icon: Clock }] : []),
      ],
    },
    {
      title: 'You',
      links: [
        { href: '/menu', label: 'Settings', Icon: Settings, detail: 'Profile, photo' },
        { href: '/menu#modules', label: 'Modules', Icon: ToggleRight, detail: 'Turn on or off' },
      ],
    },
  ]

  return (
    <dialog
      ref={ref}
      aria-labelledby="more-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
      data-menu=""
      // A bottom sheet up to 88% of the screen; the dimmed page above it closes the menu when tapped, and the handle drags
      // it down to close. Only the sheet scrolls.
      className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-[2rem] border-t border-border bg-surface p-0 text-text shadow-[0_-24px_60px_-24px_rgb(0_0_0/0.45)] backdrop:bg-black/40 open:animate-[menu-in_480ms_cubic-bezier(0.22,1,0.36,1)] open:backdrop:animate-[fade-in_300ms_ease-out] data-closing:animate-[menu-out_260ms_cubic-bezier(0.4,0,1,1)_forwards] data-closing:backdrop:animate-[fade-out_260ms_ease-in_forwards] md:hidden"
    >
      <div
        onPointerDown={drag.start}
        onPointerMove={drag.move}
        onPointerUp={drag.end}
        onPointerCancel={drag.end}
        className="sticky top-0 z-10 touch-none bg-surface/85 px-5 pt-2.5 pb-3 backdrop-blur-md"
      >
        <span aria-hidden="true" className="mx-auto mb-2 block h-1.5 w-10 rounded-pill bg-text/20" />
        <div className="flex items-center justify-between">
          <h2 id="more-title" className="text-xl font-bold tracking-tight">
            Menu
          </h2>
          <button
            type="button"
            onClick={onClose}
            className={`grid size-10 place-items-center rounded-full bg-surface-2 transition-transform active:scale-90 ${focusRing}`}
          >
            <X aria-hidden="true" className="size-5" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
      </div>

      <div className="px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <section aria-labelledby="menu-quick" className="px-2">
          <h3 id="menu-quick" className="sr-only">
            Quick add
          </h3>
          <ul className="grid grid-cols-3 gap-2">
            {quick.map(({ href, label, Icon }, i) => (
              <li
                key={href}
                className="animate-[row-in_360ms_cubic-bezier(0.22,1,0.36,1)_both]"
                style={{ animationDelay: `${60 + i * 30}ms` }}
              >
                <Link
                  href={href}
                  scroll={false}
                  onClick={onClose}
                  className={`flex items-center justify-center gap-1.5 rounded-pill bg-text px-2 py-3 text-sm font-semibold text-bg transition-transform active:scale-95 ${focusRing}`}
                >
                  <Icon aria-hidden="true" className="size-4" />
                  <span>
                    <span className="sr-only">Add </span>
                    {label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {groups.map((g, gi) => (
          <section key={g.title} aria-labelledby={`menu-${g.title}`} className="mt-4">
            <h3 id={`menu-${g.title}`} className="mb-1 px-3 text-xs font-semibold tracking-wide text-muted uppercase">
              {g.title}
            </h3>
            <ul className="flex flex-col">
              {g.links.map(({ href, label, Icon, detail }, li) => {
                const active = !href.includes('?') && !href.includes('#') && isActive(pathname, href)
                // Rows cascade in after the panel starts growing; capped so long lists don't keep you waiting.
                const order = Math.min(gi * 3 + li, 12)
                return (
                  <li
                    key={href}
                    className="animate-[row-in_360ms_cubic-bezier(0.22,1,0.36,1)_both]"
                    style={{ animationDelay: `${120 + order * 25}ms` }}
                  >
                    <Link
                      href={href}
                      onClick={onClose}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-13 items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors ${focusRing} ${
                        active ? 'bg-text text-bg' : 'hover:bg-surface-2 active:bg-surface-2'
                      }`}
                    >
                      <span
                        className={`grid size-9 shrink-0 place-items-center rounded-full ${active ? 'bg-bg text-text' : 'bg-surface-2 text-text'}`}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.9375rem] leading-tight font-semibold">{label}</span>
                        {detail && (
                          <span className={`mt-0.5 block text-xs leading-tight ${active ? 'text-bg/70' : 'text-muted'}`}>{detail}</span>
                        )}
                      </span>
                      <ChevronRight aria-hidden="true" className={`size-4 shrink-0 ${active ? 'text-bg/60' : 'text-muted'}`} />
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  )
}
