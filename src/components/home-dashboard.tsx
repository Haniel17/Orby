'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Menu } from 'lucide-react'
import { Avatar } from '@/components/avatar'
import { CategoryBars, type BarItem } from '@/components/bars'
import { Amount } from '@/components/money'
import { CATEGORY_LABEL } from '@/lib/categories'
import { localToday, nextPayday, periodStart, safeToSpend } from '@/lib/money'
import { useOrby } from '@/lib/store'
import { shiftsBetween } from '@/lib/schedule'
import type { Category } from '@/lib/types'
import { upcomingDues } from '@/lib/upcoming'

const PASTELS = ['bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']
const TOP_CATEGORIES = 4
const COMING_SHOWN = 5

const iso = (d: Date) => d.toISOString().slice(0, 10)

function dueLabel(daysLeft: number): string {
  if (daysLeft < 0) return 'Overdue'
  if (daysLeft === 0) return 'today'
  if (daysLeft === 1) return 'tomorrow'
  return `in ${daysLeft} days`
}

const tileClass =
  'flex aspect-square flex-col justify-between rounded-card bg-surface-2 p-2.5 text-left text-text transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

export function HomeDashboard() {
  const { state } = useOrby()
  const today = localToday()
  const debts = state.modules.debts ? state.debts : []
  const todayStr = iso(today)
  const periodFrom = iso(new Date(periodStart(today, state.payday)))
  const firstName = state.profile.name.trim().split(/\s+/)[0] || 'there'

  const thisPeriod = state.txns.filter(t => t.date >= periodFrom && t.date <= todayStr && t.type !== 'transfer')
  const income = thisPeriod.filter(t => t.type === 'income').reduce((sum, t) => sum + t.amount, 0)
  const expenses = thisPeriod.filter(t => t.type === 'expense')
  const spent = expenses.reduce((sum, t) => sum + t.amount, 0)

  // Top categories by spend; everything else, including the 'other' category, is one "Other" bar.
  const byCategory = new Map<Category, number>()
  for (const t of expenses) byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount)
  const ranked = [...byCategory.entries()].filter(([cat, v]) => v > 0 && cat !== 'other').sort((a, b) => b[1] - a[1])
  const top = ranked.slice(0, TOP_CATEGORIES)
  const topCats = new Set(top.map(([cat]) => cat))
  const rest = [...byCategory.entries()].filter(([cat]) => !topCats.has(cat)).reduce((sum, [, v]) => sum + v, 0)
  const bars: BarItem[] = top.map(([cat, value], i) => ({ label: CATEGORY_LABEL[cat], value, colorClass: PASTELS[i] }))
  if (rest > 0) bars.push({ label: 'Other', value: rest, colorClass: 'bg-muted' })

  const safe = safeToSpend({
    accounts: state.accounts,
    txns: state.txns,
    commitments: state.commitments,
    debts,
    savings: state.savings,
    salary: state.salary,
    today,
    payday: state.payday,
  })
  const payday = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    nextPayday(today, state.payday),
  )

  const shifts = shiftsBetween(state.schedule, today, today)
  const planned = state.planner
    .filter(p => p.date === todayStr)
    .sort((a, b) => (a.start ?? '99:99').localeCompare(b.start ?? '99:99'))
  const allComing = upcomingDues(state, today, Number.POSITIVE_INFINITY)
  const coming = allComing.slice(0, COMING_SHOWN)
  const comingMore = allComing.length - coming.length

  return (
    <div className="grid gap-4 md:gap-6 lg:grid-cols-2 lg:items-start">
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <header className="rounded-card bg-gradient-to-b from-header-from to-header-to p-5 text-on-header">
          <div className="flex items-center justify-between">
            <Link
              href="/menu"
              aria-label="Open settings"
              className="grid size-11 place-items-center rounded-pill bg-surface text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <Menu aria-hidden="true" className="size-5" />
            </Link>
            <Avatar size={44} />
          </div>
          <h1 className="mt-6 font-normal">
            <span className="block text-base">Welcome back,</span>
            <span className="block text-3xl font-bold wrap-break-word">{firstName}</span>
          </h1>
        </header>

        <section
          aria-labelledby="safe-heading"
          className="flex min-w-0 flex-col gap-2 rounded-card bg-surface-2 px-5 py-5"
        >
          <h2 id="safe-heading" className="flex items-baseline justify-between gap-3 text-sm text-muted">
            <span className="font-medium">Safe to spend</span>
            <span className="rounded-pill bg-surface px-3 py-1 text-xs">until {payday}</span>
          </h2>
          <Amount
            paise={safe}
            className="block max-w-full text-[2rem] leading-tight font-bold tracking-tight whitespace-nowrap text-text tabular-nums min-[400px]:text-4xl"
          />
        </section>

        <section aria-label="This period" className="rounded-card bg-surface p-5">
          <ul className="flex flex-col divide-y divide-border">
            <li className="flex items-center justify-between gap-4 py-3">
              <span className="text-sm text-muted">Recent income</span>
              <Amount paise={income} className="font-semibold text-success" />
            </li>
            <li className="flex items-center justify-between gap-4 py-3">
              <span className="text-sm text-muted">Recent expenses</span>
              <Amount paise={spent} className="font-semibold text-text" />
            </li>
          </ul>
        </section>

        <nav aria-label="Quick actions" className="grid grid-cols-3 gap-3">
          <Link href="/finance?add=expense" className={tileClass}>
            <Icon><ArrowUpRight aria-hidden="true" className="size-4" /></Icon>
            <span className="text-sm leading-tight font-semibold">Add expense</span>
          </Link>
          <Link href="/finance?add=income" className={tileClass}>
            <Icon><ArrowDownLeft aria-hidden="true" className="size-4" /></Icon>
            <span className="text-sm leading-tight font-semibold">Add income</span>
          </Link>
          <Link href="/finance#transactions" className={tileClass}>
            <Icon><ArrowRight aria-hidden="true" className="size-4" /></Icon>
            <span className="text-sm leading-tight font-semibold">View transactions</span>
          </Link>
        </nav>
      </div>

      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <section aria-labelledby="report-heading" className="rounded-card bg-surface p-5">
          <h2 id="report-heading" className="text-lg font-semibold text-text">
            Financial report
          </h2>
          <p className="text-sm text-muted">Where this period&apos;s spending went</p>
          <div className="mt-5">
            {bars.length > 0 ? (
              <CategoryBars items={bars} />
            ) : (
              <p className="text-sm text-muted">No expenses this period yet.</p>
            )}
          </div>
        </section>

        <section aria-labelledby="today-heading" className="rounded-card bg-surface p-5">
          <h2 id="today-heading" className="text-lg font-semibold text-text">
            Today
          </h2>
          {planned.length > 0 || shifts.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-3">
              {shifts.map(s => (
                <li key={`shift-${s.date}`} className="flex min-w-0 items-baseline gap-3">
                  <span className="w-24 shrink-0 text-sm tabular-nums text-muted">{`${s.start}–${s.end}`}</span>
                  <span className="min-w-0 text-sm wrap-break-word text-text">Work shift</span>
                </li>
              ))}
              {planned.map(p => (
                <li key={p.id} className="flex min-w-0 items-baseline gap-3">
                  <span className="w-24 shrink-0 text-sm tabular-nums text-muted">
                    {p.start ? (p.end ? `${p.start}–${p.end}` : p.start) : 'All day'}
                  </span>
                  <span className="min-w-0 text-sm wrap-break-word text-text">{p.title}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Nothing planned today.</p>
          )}
        </section>

        <section aria-labelledby="coming-heading" className="rounded-card bg-surface p-5">
          <h2 id="coming-heading" className="text-lg font-semibold text-text">
            Coming up
          </h2>
          {coming.length > 0 ? (
            <ul className="mt-3 flex flex-col divide-y divide-border">
              {coming.map(d => (
                <li key={`${d.kind}-${d.id}`} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text">{d.name}</p>
                    <p className={`text-xs ${d.daysLeft < 0 ? 'text-danger' : 'text-muted'}`}>{dueLabel(d.daysLeft)}</p>
                  </div>
                  <Amount paise={d.amount} className="shrink-0 font-semibold text-text" />
                </li>
              ))}
              {comingMore > 0 && (
                <li className="pt-3">
                  <Link
                    href="/finance"
                    className="text-sm font-semibold text-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    and {comingMore} more
                  </Link>
                </li>
              )}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">Nothing due before payday.</p>
          )}
        </section>
      </div>
    </div>
  )
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <span className="flex justify-end">
      <span className="grid size-8 place-items-center rounded-full bg-accent text-on-accent">{children}</span>
    </span>
  )
}
