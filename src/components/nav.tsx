'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, ChartLine, House, Menu, Wallet, type LucideIcon } from 'lucide-react'
import { useOrbyOptional } from '@/lib/store'

// Module routes drop out of the bar when their module is off; the data stays.
const ITEMS: { href: string; label: string; Icon: LucideIcon; module?: 'investments' }[] = [
  { href: '/finance', label: 'Finance', Icon: Wallet },
  { href: '/planner', label: 'Planner', Icon: CalendarDays },
  { href: '/home', label: 'Home', Icon: House },
  { href: '/investments', label: 'Invest', Icon: ChartLine, module: 'investments' },
  { href: '/menu', label: 'Menu', Icon: Menu },
]

// Phone: bottom bar. 768px+: side rail, icons only. 1024px+: side menu with labels and the wordmark.
export function AppNav() {
  const pathname = usePathname()
  // Null until the stored state is read; the nav then shows every item, as before.
  const orby = useOrbyOptional()
  const items = ITEMS.filter(i => i.module === undefined || orby?.state.modules[i.module] !== false)

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:inset-x-auto md:inset-y-0 md:left-0 md:w-20 md:border-t-0 md:border-r md:bg-surface md:pb-0 md:backdrop-blur-none lg:w-60"
    >
      <div className="hidden px-4 pt-6 pb-4 text-xl font-semibold text-text lg:block">Orby</div>
      <ul className="flex justify-around px-1 pt-1.5 pb-1 md:flex-col md:gap-2 md:px-2 md:pt-4 md:pb-0 lg:px-3">
        {items.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`)
          return (
            <li key={href} className="flex-1 md:flex-none">
              {/* Phone: the active state is a capsule around the icon, so it stays inside the bar. 768px+: the whole item. */}
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={[
                  'flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[0.6875rem] font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                  'md:min-h-12 md:rounded-pill md:px-0 md:text-xs lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-sm',
                  active ? 'text-text md:bg-accent md:text-on-accent' : 'text-muted hover:text-text',
                ].join(' ')}
              >
                <span
                  className={`grid h-8 w-14 place-items-center rounded-pill transition-colors md:h-auto md:w-auto ${
                    active ? 'bg-accent text-on-accent md:bg-transparent md:text-current' : ''
                  }`}
                >
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className={`nav-label md:sr-only lg:not-sr-only ${active ? 'font-semibold' : ''}`}>{label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
