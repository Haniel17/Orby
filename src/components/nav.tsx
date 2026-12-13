'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  ChartLine,
  ChartPie,
  Clock,
  CreditCard,
  HandCoins,
  House,
  Landmark,
  ListChecks,
  Menu,
  Plus,
  Receipt,
  Repeat,
  Settings,
  ToggleRight,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { FINANCE_SECTIONS } from '@/components/finance-tabs'
import { useOrbyOptional } from '@/lib/store'

// `full` is the page's whole name, shown when the side rail opens; the phone bar keeps the short label.
type Item = { href: string; label: string; full?: string; Icon: LucideIcon; module?: 'investments' }

// Module routes drop out of the bar when their module is off; the data stays.
const MAIN: Item[] = [
  { href: '/finance', label: 'Finance', Icon: Wallet },
  { href: '/planner', label: 'Planner', Icon: CalendarDays },
  { href: '/home', label: 'Home', Icon: House },
  { href: '/investments', label: 'Invest', full: 'Investments', Icon: ChartLine, module: 'investments' },
]
// On phones these live in the pull-out menu; from 768px they sit in the side menu.
const MORE: Item[] = [
  { href: '/tasks', label: 'Tasks', Icon: ListChecks },
  { href: '/menu', label: 'Settings', Icon: Settings },
]

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`)
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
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

// Phone: the active state is a capsule around the icon, so it stays inside the bar. 768px+: the button fills black, a circle when closed and a pill when open.
function ItemBody({ Icon, label, full, active }: { Icon: LucideIcon; label: string; full?: string; active: boolean }) {
  return (
    <>
      <span
        className={`grid h-8 w-16 place-items-center rounded-pill transition-colors duration-200 md:size-12 md:shrink-0 ${
          active ? 'bg-accent text-on-accent md:bg-transparent md:text-current' : ''
        }`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <span className={`${labelClass} ${active ? 'font-semibold' : ''}`}>
        {full ? (
          <>
            <span className="md:hidden">{label}</span>
            <span className="hidden md:inline">{full}</span>
          </>
        ) : (
          label
        )}
      </span>
    </>
  )
}

// Orby's mark: a ring with a small body in orbit.
function Logo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-12 text-text">
      <circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="24" cy="24" r="7" fill="currentColor" />
      <circle cx="37" cy="11" r="5" className="fill-pastel-1" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  )
}

// Phone: bottom bar whose last item pulls out a menu. 768px+: a slim rail of round icon buttons that slides open on hover or keyboard focus to show each page's name.
export function AppNav() {
  const pathname = usePathname()
  // Null until the stored state is read; the nav then shows every item, as before.
  const orby = useOrbyOptional()
  const main = MAIN.filter(i => i.module === undefined || orby?.state.modules[i.module] !== false)
  const moreActive = MORE.some(i => isActive(pathname, i.href))
  const [open, setOpen] = useState(false)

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
      className={`group/nav fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:inset-x-auto md:inset-y-0 md:left-0 md:flex md:w-24 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-t-0 md:border-r md:bg-bg md:px-6 md:py-6 md:backdrop-blur-none md:transition-[width] md:duration-300 ${ease} md:hover:w-60 md:hover:delay-100 md:has-[:focus-visible]:w-60`}
    >
      <Link href="/home" aria-label="Orby home" className={`hidden items-center gap-1 rounded-full md:flex ${focusRing}`}>
        <span className="shrink-0">
          <Logo />
        </span>
        <span className={`text-xl font-bold tracking-tight ${labelClass}`}>Orby</span>
      </Link>
      <ul className="flex justify-around px-1 py-1.5 md:my-auto md:flex-col md:gap-3 md:p-0">
        {main.map(item => (
          <li key={item.href} className="flex-1 md:flex-none">
            {link(item)}
          </li>
        ))}
        {MORE.filter(i => i.href !== '/menu').map(item => (
          <li key={item.href} className="hidden md:block">
            {link(item)}
          </li>
        ))}
        <li className="flex-1 md:hidden">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className={`${itemClass} ${moreActive ? 'text-text' : 'text-muted hover:text-text'}`}
          >
            <ItemBody Icon={Menu} label="Menu" active={moreActive} />
          </button>
        </li>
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
  const on = (m?: 'debts' | 'investments') => m === undefined || modules?.[m] !== false

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    d.addEventListener('close', onClose)
    return () => d.removeEventListener('close', onClose)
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
        { href: '/planner', label: 'Planner', Icon: CalendarDays },
        {
          href: '/tasks',
          label: 'Tasks',
          Icon: ListChecks,
          detail: openTasks === undefined ? undefined : openTasks === 0 ? 'All done' : `${openTasks} to do`,
        },
        { href: '/menu#work-schedule', label: 'Work schedule', Icon: Clock },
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
      className="m-0 max-h-[88dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 open:animate-[sheet-up_220ms_cubic-bezier(0.22,1,0.36,1)] md:hidden"
    >
      <div className="px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div aria-hidden="true" className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-border" />
        <div className="mb-4 flex items-center justify-between">
          <h2 id="more-title" className="text-xl font-bold tracking-tight">
            Menu
          </h2>
          <button type="button" onClick={onClose} className={`grid size-10 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
            <X aria-hidden="true" className="size-5" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>

        <section aria-labelledby="menu-quick">
          <h3 id="menu-quick" className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
            Quick add
          </h3>
          <ul className="grid grid-cols-3 gap-2">
            {quick.map(({ href, label, Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  scroll={false}
                  onClick={onClose}
                  className={`flex flex-col items-center gap-2 rounded-2xl bg-text px-2 py-3.5 text-sm font-semibold text-bg transition-opacity active:opacity-80 ${focusRing}`}
                >
                  <Icon aria-hidden="true" className="size-5" />
                  <span>
                    <span className="sr-only">Add </span>
                    {label}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {groups.map(g => (
          <section key={g.title} aria-labelledby={`menu-${g.title}`} className="mt-5">
            <h3 id={`menu-${g.title}`} className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
              {g.title}
            </h3>
            <ul className="grid grid-cols-2 gap-2">
              {g.links.map(({ href, label, Icon, detail }) => {
                const active = !href.includes('?') && !href.includes('#') && isActive(pathname, href)
                return (
                  <li key={href} className="min-w-0">
                    <Link
                      href={href}
                      onClick={onClose}
                      aria-current={active ? 'page' : undefined}
                      className={`flex h-full min-h-14 min-w-0 items-center gap-2.5 rounded-2xl p-2.5 transition-colors ${focusRing} ${
                        active ? 'bg-text text-bg' : 'bg-surface-2 hover:bg-bg'
                      }`}
                    >
                      <span
                        className={`grid size-8 shrink-0 place-items-center rounded-full ${active ? 'bg-bg text-text' : 'bg-surface text-text'}`}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm leading-tight font-semibold">{label}</span>
                        {detail && (
                          <span className={`mt-0.5 block text-xs leading-tight ${active ? 'text-bg/70' : 'text-muted'}`}>{detail}</span>
                        )}
                      </span>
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
