'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useOrbyOptional } from '@/lib/store'

export interface FinanceSection {
  href: string
  label: string
  module?: 'debts' | 'investments'
}

// Every Finance page, in tab order. The menu sheet lists the same pages.
export const FINANCE_SECTIONS: FinanceSection[] = [
  { href: '/finance', label: 'Overview' },
  { href: '/finance/transactions', label: 'Transactions' },
  { href: '/finance/analytics', label: 'Analytics' },
  { href: '/finance/accounts', label: 'Accounts' },
  { href: '/finance/budgets', label: 'Budgets' },
  { href: '/finance/goals', label: 'Goals' },
  { href: '/finance/bills', label: 'Bills' },
  { href: '/finance/subscriptions', label: 'Subscriptions' },
  { href: '/finance/debts', label: 'Debts', module: 'debts' },
  { href: '/finance/deposits', label: 'Fixed deposits', module: 'investments' },
]

// One scrolling row of pills on a phone; the current page's pill is scrolled into view.
export function FinanceTabs() {
  const pathname = usePathname()
  const orby = useOrbyOptional()
  const ref = useRef<HTMLUListElement>(null)
  const sections = FINANCE_SECTIONS.filter(s => s.module === undefined || orby?.state.modules[s.module] !== false)

  useEffect(() => {
    const list = ref.current
    const active = list?.querySelector<HTMLElement>('[aria-current="page"]')
    // Scrolls only the row, never the page.
    if (list && active) list.scrollLeft = active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2
  }, [pathname])

  return (
    <nav aria-label="Finance sections" className="-mx-4 mb-6 md:mx-0">
      <ul
        ref={ref}
        className="relative flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {sections.map(s => {
          const active = pathname === s.href
          return (
            <li key={s.href} className="shrink-0">
              <Link
                href={s.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex h-10 items-center rounded-pill px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  active ? 'bg-text text-bg' : 'bg-surface text-text hover:bg-surface-2'
                }`}
              >
                {s.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
