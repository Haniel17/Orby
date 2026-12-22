'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowLeft,
  ArrowLeftRight,
  ChartPie,
  ChevronRight,
  CreditCard,
  Landmark,
  PiggyBank,
  ReceiptText,
  Repeat,
  Users,
  Wallet,
  WalletCards,
  type LucideIcon,
} from 'lucide-react'
import { accountBalance, formatINR } from '@/lib/money'
import { useOrby } from '@/lib/store'
import { emptyBook, totals } from '@/lib/split'
import { moduleOn, type ModuleKey, type OrbyState } from '@/lib/sample-data'

export interface FinanceSection {
  href: string
  label: string
  module?: ModuleKey
}

// Every Finance page, in hub order. The menu sheet lists the same pages.
export const FINANCE_SECTIONS: FinanceSection[] = [
  { href: '/finance', label: 'Overview' },
  { href: '/finance/transactions', label: 'Transactions' },
  { href: '/finance/accounts', label: 'Accounts' },
  { href: '/finance/budgets', label: 'Budgets' },
  { href: '/finance/goals', label: 'Savings goals', module: 'goals' },
  { href: '/finance/subscriptions', label: 'Subscriptions' },
  { href: '/finance/split', label: 'Split' },
  { href: '/finance/bills', label: 'Bills' },
  { href: '/finance/debts', label: 'Debts', module: 'debts' },
  { href: '/finance/deposits', label: 'Fixed deposits', module: 'investments' },
  { href: '/finance/analytics', label: 'Analytics' },
]

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
const monthly = (s: OrbyState, groups: string[]) =>
  `${formatINR(sum(s.commitments.filter(c => groups.includes(c.group)).map(c => c.amount)))} a month`
const count = (n: number, one: string, many: string) => (n === 0 ? `No ${many} yet` : `${n} ${n === 1 ? one : many}`)

// The icon and one live line each hub button shows.
// Each section keeps one pastel for its icon, cycling through the four, as Home's tiles do.
const TONES = ['bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']

export const DETAIL: Record<string, { Icon: LucideIcon; line: (s: OrbyState) => string }> = {
  '/finance/transactions': { Icon: ArrowLeftRight, line: s => count(s.txns.length, 'entry', 'entries') },
  '/finance/accounts': {
    Icon: Wallet,
    line: s => (s.accounts.length ? `${formatINR(sum(s.accounts.map(a => accountBalance(a, s.txns))))} in total` : 'No accounts yet'),
  },
  '/finance/budgets': { Icon: WalletCards, line: s => count(Object.keys(s.budgets).length, 'budget', 'budgets') },
  '/finance/goals': {
    Icon: PiggyBank,
    line: s => (s.goals.length ? `${formatINR(sum(s.goals.map(g => g.saved)))} saved` : 'No goals yet'),
  },
  '/finance/subscriptions': { Icon: Repeat, line: s => monthly(s, ['subscriptions']) },
  '/finance/split': {
    Icon: Users,
    line: s => {
      const { owedToMe, iOwe } = totals(s.split ?? emptyBook())
      return owedToMe ? `${formatINR(owedToMe)} owed to you` : iOwe ? `You owe ${formatINR(iOwe)}` : 'Split costs with friends'
    },
  },
  '/finance/bills': { Icon: ReceiptText, line: s => monthly(s, ['rent', 'travel']) },
  '/finance/debts': { Icon: CreditCard, line: s => `${formatINR(sum(s.debts.map(d => d.owed)))} owed` },
  '/finance/deposits': { Icon: Landmark, line: s => `${formatINR(sum(s.fds.map(f => f.principal)))} deposited` },
  '/finance/analytics': { Icon: ChartPie, line: () => 'Where it all goes' },
}

// The Finance overview's way into every section: one button each, with a live figure.
export function FinanceHub() {
  const { state } = useOrby()
  const sections = FINANCE_SECTIONS.filter(s => DETAIL[s.href] && (s.module === undefined || moduleOn(state.modules, s.module)))
  // The last tile stretches over whatever its row leaves empty: two columns on phones, three from 768px.
  const lastSpan = `${sections.length % 2 === 1 ? 'col-span-2' : ''} ${['md:col-span-1', 'md:col-span-3', 'md:col-span-2'][sections.length % 3]}`
  return (
    <nav aria-labelledby="finance-sections-heading" className="flex flex-col gap-3">
      <h2 id="finance-sections-heading" className="text-lg font-semibold text-text">
        Everything in Finance
      </h2>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
        {sections.map((s, i) => {
          const { Icon, line } = DETAIL[s.href]
          return (
            <li key={s.href} className={`min-w-0 ${i === sections.length - 1 ? lastSpan : ''}`}>
              <Link
                href={s.href}
                className="group flex h-full min-w-0 flex-col gap-4 rounded-card bg-surface p-4 transition-[translate,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(0_0_0/0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98] md:p-5"
              >
                <span className="flex items-center justify-between">
                  <span className={`grid size-11 place-items-center rounded-2xl text-on-pastel ${TONES[i % TONES.length]}`}>
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 text-muted transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-text">{s.label}</span>
                  <span className="mt-0.5 block truncate text-sm text-muted tabular-nums">{line(state)}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

// Every Finance page but the overview opens with a way back to it.
// No scroll to the top: the overview returns to where it was left (page-transition.tsx).
export function FinanceBack() {
  const pathname = usePathname()
  if (pathname === '/finance') return null
  return (
    <Link
      href="/finance"
      scroll={false}
      className="mb-4 inline-flex h-10 items-center gap-1.5 rounded-pill bg-surface pr-4 pl-3 text-sm font-medium text-text transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Finance
    </Link>
  )
}
