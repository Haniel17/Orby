'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, ChartLine, ChevronRight, House, ListChecks, Menu, Settings, Wallet, X, type LucideIcon } from 'lucide-react'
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

// Labels sit hidden beside the icon and fade in as the rail opens, a beat after it starts moving.
const labelClass = `md:whitespace-nowrap md:opacity-0 md:-translate-x-2 md:transition-[opacity,translate] md:duration-300 ${ease} md:group-hover/nav:translate-x-0 md:group-hover/nav:opacity-100 md:group-hover/nav:delay-75 md:group-focus-within/nav:translate-x-0 md:group-focus-within/nav:opacity-100`

// Phone: the active state is a capsule around the icon, so it stays inside the bar. 768px+: the button fills black, a circle when closed and a pill when open.
function ItemBody({ Icon, label, full, active }: { Icon: LucideIcon; label: string; full?: string; active: boolean }) {
  return (
    <>
      <span
        className={`grid h-8 w-14 place-items-center rounded-pill transition-colors md:size-12 md:shrink-0 ${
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
      className={`group/nav fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:inset-x-auto md:inset-y-0 md:left-0 md:flex md:w-24 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-t-0 md:border-r md:bg-bg md:px-6 md:py-6 md:backdrop-blur-none md:transition-[width,box-shadow] md:duration-300 ${ease} md:hover:w-60 md:hover:shadow-[12px_0_40px_-12px_rgba(20,20,20,0.18)] md:focus-within:w-60`}
    >
      <Link href="/home" aria-label="Orby home" className={`hidden items-center gap-1 rounded-full md:flex ${focusRing}`}>
        <span className="shrink-0">
          <Logo />
        </span>
        <span className={`text-xl font-bold tracking-tight ${labelClass}`}>Orby</span>
      </Link>
      <ul className="flex justify-around px-1 pt-1.5 pb-1 md:my-auto md:flex-col md:gap-3 md:p-0">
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
      <MoreSheet open={open} onClose={() => setOpen(false)} openTasks={orby?.state.tasks.filter(t => !t.done).length} />
    </nav>
  )
}

// The phone's pull-out menu: a bottom sheet over the page, closed by Escape, the close button, the backdrop or a link.
function MoreSheet({ open, onClose, openTasks }: { open: boolean; onClose: () => void; openTasks?: number }) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()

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

  const detail: Record<string, string> = {
    '/tasks': openTasks === undefined ? 'Your to-do list' : openTasks === 0 ? 'All done' : `${openTasks} to do`,
    '/menu': 'Profile, work schedule, modules',
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="more-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="m-0 w-full max-w-none rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 open:animate-[sheet-up_220ms_cubic-bezier(0.22,1,0.36,1)] md:hidden"
    >
      <div className="px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div aria-hidden="true" className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-border" />
        <div className="mb-3 flex items-center justify-between">
          <h2 id="more-title" className="text-lg font-semibold">
            Menu
          </h2>
          <button type="button" onClick={onClose} className={`grid size-10 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
            <X aria-hidden="true" className="size-5" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
        <ul className="flex flex-col gap-2">
          {MORE.map(({ href, label, Icon }) => {
            const active = isActive(pathname, href)
            return (
              <li key={href}>
                <Link
                  href={href}
                  onClick={onClose}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-4 rounded-2xl p-3 transition-colors ${focusRing} ${active ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{label}</span>
                    <span className="block text-sm text-muted">{detail[href]}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 text-muted" />
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </dialog>
  )
}
