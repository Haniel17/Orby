'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Bell, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { Avatar } from '@/components/avatar'
import { CategoryBars, type BarItem } from '@/components/bars'
import { Amount } from '@/components/money'
import { monthlyFlow } from '@/lib/cashflow'
import { CATEGORY_LABEL } from '@/lib/categories'
import { dayOf, formatINR, localToday, netWorth, netWorthInputs, nextPayday, periodStart, safeToSpend } from '@/lib/money'
import { isoOf, monthWeeks } from '@/lib/planner'
import { shiftsBetween } from '@/lib/schedule'
import { useOrby } from '@/lib/store'
import { localNow, reminderStatus, sortTasks } from '@/lib/tasks'
import type { Category } from '@/lib/types'
import { upcomingDues } from '@/lib/upcoming'

const PASTELS = ['bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']
const TOP_CATEGORIES = 4
const COMING_SHOWN = 4
const CHECKLIST_SHOWN = 5
const FLOW_MONTHS = 6
const FLOW_BAR_PX = 176
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const card = 'min-w-0 rounded-card bg-surface p-5'
const utc = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' })
const monthFmt = utc({ month: 'long', year: 'numeric' })
const shortMonth = utc({ month: 'short' })
const dayFmt = utc({ weekday: 'long', day: 'numeric', month: 'long' })
const compactINR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 })

function dueLabel(daysLeft: number): string {
  if (daysLeft < 0) return 'Overdue'
  if (daysLeft === 0) return 'Due today'
  if (daysLeft === 1) return 'Due tomorrow'
  return `Due in ${daysLeft} days`
}

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function HomeDashboard() {
  const { state } = useOrby()
  const now = new Date()
  const today = localToday(now)
  const firstName = state.profile.name.trim().split(/\s+/)[0] || 'there'
  const nw = netWorth({ accounts: state.accounts, txns: state.txns, ...netWorthInputs(state), usdInr: state.usdInr.rate })
  const safe = safeToSpend({
    accounts: state.accounts,
    txns: state.txns,
    commitments: state.commitments,
    debts: state.modules.debts ? state.debts : [],
    savings: state.savings,
    salary: state.salary,
    today,
    payday: state.payday,
  })
  const payday = utc({ day: 'numeric', month: 'short' }).format(nextPayday(today, state.payday))
  const remindersDue = state.tasks.filter(t => reminderStatus(t, localNow(now)) === 'due').length

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <header className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted">{greeting(now.getHours())}</p>
            <h1 className="text-3xl font-semibold tracking-tight wrap-break-word text-text md:text-4xl">Hello, {firstName}</h1>
            <p className="mt-1 text-sm text-muted">Your money and your month, at a glance.</p>
          </div>
          <div className="xl:hidden">
            <HeaderIcons remindersDue={remindersDue} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <Stat label="Net worth">
            <Amount paise={nw.total} />
          </Stat>
          <span aria-hidden="true" className="hidden h-10 w-px bg-border sm:block" />
          <Stat label={`Safe to spend · until ${payday}`}>
            <Amount paise={safe} />
          </Stat>
          <div className="flex w-full gap-2 sm:w-auto">
            <Link
              href="/finance?add=expense"
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-pill bg-text px-5 text-sm font-semibold text-bg sm:flex-none ${focusRing}`}
            >
              <ArrowUpRight aria-hidden="true" className="size-4" />
              Add expense
            </Link>
            <Link
              href="/finance?add=income"
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-pill bg-surface px-5 text-sm font-semibold text-text hover:bg-surface-2 sm:flex-none ${focusRing}`}
            >
              <ArrowDownLeft aria-hidden="true" className="size-4" />
              Add income
            </Link>
          </div>
          <div className="hidden xl:block">
            <HeaderIcons remindersDue={remindersDue} />
          </div>
        </div>
      </header>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-start 2xl:grid-cols-[21rem_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <MonthCard today={today} />
          <ChecklistCard now={localNow(now)} />
          <ComingUpCard today={today} />
        </div>
        {/* Wide screens: Today becomes a tall column beside cash flow and spending, so the width gets used. */}
        <div className="grid min-w-0 gap-4 md:gap-6 xl:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_24rem] [&>*]:min-w-0 [&>*>section]:h-full">
          <div className="xl:col-span-2 2xl:col-span-1">
            <CashFlowCard today={today} />
          </div>
          <div>
            <SpendingCard today={today} />
          </div>
          <div className="2xl:col-start-2 2xl:row-span-2 2xl:row-start-1">
            <TodayCard today={today} />
          </div>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="text-2xl font-semibold tracking-tight whitespace-nowrap text-text tabular-nums md:text-[1.75rem]">{children}</p>
    </div>
  )
}

function HeaderIcons({ remindersDue }: { remindersDue: number }) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Link
        href="/tasks"
        aria-label={remindersDue > 0 ? `Tasks, ${remindersDue} reminder${remindersDue === 1 ? '' : 's'} due` : 'Tasks'}
        className={`relative grid size-11 place-items-center rounded-full bg-surface text-text hover:bg-surface-2 ${focusRing}`}
      >
        <Bell aria-hidden="true" className="size-5" />
        {remindersDue > 0 && (
          <span aria-hidden="true" className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-pastel-1 ring-2 ring-surface" />
        )}
      </Link>
      <Link href="/menu" aria-label="Open settings" className={`rounded-full ${focusRing}`}>
        <Avatar size={44} />
      </Link>
    </div>
  )
}

function CardHeader({ id, title, action }: { id: string; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-lg font-semibold text-text">
        {title}
      </h2>
      {action}
    </div>
  )
}

function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-1 rounded-pill text-sm font-medium text-muted hover:text-text ${focusRing}`}>
      {children}
      <ArrowRight aria-hidden="true" className="size-3.5" />
    </Link>
  )
}

// Month at a glance: this week's row is tinted, today is filled, and days with plans carry a dot.
function MonthCard({ today }: { today: Date }) {
  const { state } = useOrby()
  const [offset, setOffset] = useState(0)
  const shown = new Date(dayOf(today.getUTCFullYear(), today.getUTCMonth() + offset, 1))
  const todayIso = isoOf(today)
  const planned = new Set(state.planner.map(p => p.date))
  const arrow = `grid size-8 place-items-center rounded-full bg-surface text-text hover:bg-bg ${focusRing}`

  return (
    <section aria-labelledby="month-heading" className="min-w-0 rounded-card bg-surface-2 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="month-heading" className="text-lg font-semibold text-text" aria-live="polite">
          {monthFmt.format(shown)}
        </h2>
        <div className="flex gap-1.5">
          <button type="button" aria-label="Previous month" onClick={() => setOffset(o => o - 1)} className={arrow}>
            <ChevronLeft aria-hidden="true" className="size-4" />
          </button>
          <button type="button" aria-label="Next month" onClick={() => setOffset(o => o + 1)} className={arrow}>
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
      <div aria-hidden="true" className="mt-4 grid grid-cols-7 px-1 text-center text-[0.6875rem] font-medium text-muted">
        {WEEKDAYS.map(w => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <ul className="mt-2 flex flex-col gap-0.5">
        {monthWeeks(shown).map((week, i) => {
          const thisWeek = week.some(d => d !== null && isoOf(d) === todayIso)
          return (
            // Every row is the circles plus an even 4px all round, so this week's band hugs its first and last day.
            <li key={i} className={`grid grid-cols-7 rounded-pill p-1 ${thisWeek ? 'bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.06)]' : ''}`}>
              {week.map((d, j) => {
                if (d === null) return <span key={j} />
                const iso = isoOf(d)
                const isToday = iso === todayIso
                return (
                  <span
                    key={iso}
                    aria-current={isToday ? 'date' : undefined}
                    className={`relative mx-auto grid size-8 place-items-center rounded-full text-xs tabular-nums ${isToday ? 'bg-pastel-3 font-bold text-on-pastel' : 'text-text'}`}
                  >
                    {d.getUTCDate()}
                    {/* The dot sits clear of the number, in the circle's lower edge. */}
                    {planned.has(iso) && <span className="absolute bottom-[3px] size-1 rounded-full bg-current" />}
                    {planned.has(iso) && <span className="sr-only"> (plans)</span>}
                  </span>
                )
              })}
            </li>
          )
        })}
      </ul>
      <div className="mt-4">
        <CardLink href="/planner">Open planner</CardLink>
      </div>
    </section>
  )
}

function ChecklistCard({ now }: { now: string }) {
  const { state, toggleTask } = useOrby()
  const open = sortTasks(state.tasks).filter(t => !t.done)
  const done = sortTasks(state.tasks).filter(t => t.done)
  const shown = [...open, ...done].slice(0, CHECKLIST_SHOWN)

  return (
    <section aria-labelledby="checklist-heading" className={card}>
      <CardHeader id="checklist-heading" title="Checklist" action={<CardLink href="/tasks">All tasks</CardLink>} />
      {shown.length > 0 ? (
        <ul className="mt-3 flex flex-col divide-y divide-border">
          {shown.map(t => (
            <li key={t.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                <input type="checkbox" checked={t.done} onChange={() => toggleTask(t.id)} className="peer sr-only" />
                <span
                  aria-hidden="true"
                  className={`grid size-5 shrink-0 place-items-center rounded-full border-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
                    t.done ? 'border-text bg-text text-bg' : 'border-muted'
                  }`}
                >
                  {t.done && <Check className="size-3" strokeWidth={3} />}
                </span>
                <span className={`min-w-0 flex-1 truncate text-sm ${t.done ? 'text-muted line-through' : 'text-text'}`}>{t.title}</span>
                {reminderStatus(t, now) === 'due' && (
                  <span className="shrink-0 rounded-pill bg-pastel-1 px-2 py-0.5 text-[0.6875rem] font-semibold text-on-pastel">
                    Reminder
                  </span>
                )}
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">Nothing to do. Add a task to see it here.</p>
      )}
      {open.length > 0 && (
        <p className="mt-3 text-xs text-muted">
          {open.length} to do · {done.length} done
        </p>
      )}
    </section>
  )
}

function ComingUpCard({ today }: { today: Date }) {
  const { state } = useOrby()
  const all = upcomingDues(state, today, Number.POSITIVE_INFINITY)
  const coming = all.slice(0, COMING_SHOWN)

  return (
    <section aria-labelledby="coming-heading" className={card}>
      <CardHeader
        id="coming-heading"
        title="Coming up"
        action={all.length > coming.length ? <CardLink href="/finance">{all.length - coming.length} more</CardLink> : undefined}
      />
      {coming.length > 0 ? (
        <ul className="mt-3 flex flex-col divide-y divide-border">
          {coming.map(d => (
            <li key={`${d.kind}-${d.id}`} className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-text">{d.name}</p>
                <p className={`text-xs ${d.daysLeft < 0 ? 'font-semibold text-danger' : 'text-muted'}`}>{dueLabel(d.daysLeft)}</p>
              </div>
              <Amount paise={d.amount} className="shrink-0 text-sm font-semibold text-text" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">Nothing due before payday.</p>
      )}
    </section>
  )
}

// Income against spending for the last six months, with this month's totals and what was kept.
export function CashFlowCard({ today }: { today: Date }) {
  const { state } = useOrby()
  const months = monthlyFlow(state.txns, today, FLOW_MONTHS)
  const current = months[months.length - 1]
  const kept = current.income - current.spent
  const rate = current.income > 0 ? Math.round((kept / current.income) * 100) : null
  const top = Math.max(1, ...months.flatMap(m => [m.income, m.spent]))
  const height = (v: number) => (v > 0 ? Math.max(6, Math.round((v / top) * FLOW_BAR_PX)) : 0)
  const label = (key: string) => shortMonth.format(new Date(`${key}-01T00:00:00Z`))

  return (
    <section aria-labelledby="flow-heading" className="min-w-0 rounded-card bg-surface p-5 md:p-6">
      <CardHeader id="flow-heading" title="Cash flow" action={<CardLink href="/finance/transactions">Transactions</CardLink>} />
      <p className="text-sm text-muted">
        Last {FLOW_MONTHS} months
        {months.slice(0, -1).every(m => m.income === 0 && m.spent === 0) && ' · earlier months fill in as you log transactions'}
      </p>

      <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
        <FlowStat label="Income" tone="bg-pastel-2">
          <Amount paise={current.income} />
        </FlowStat>
        <FlowStat label="Spent" tone="bg-text">
          <Amount paise={current.spent} />
        </FlowStat>
        <FlowStat label={rate === null ? 'Kept' : `Kept · ${rate}%`} tone="bg-pastel-3">
          <span className={kept < 0 ? 'text-danger' : undefined}>
            {kept < 0 ? '−' : ''}
            <Amount paise={Math.abs(kept)} />
          </span>
        </FlowStat>
      </dl>

      <ul className="mt-6 flex items-end gap-2 border-b border-border sm:gap-4" style={{ height: FLOW_BAR_PX + 8 }}>
        {months.map((m, i) => {
          const isNow = i === months.length - 1
          return (
            <li
              key={m.key}
              aria-label={`${label(m.key)}: income ${formatINR(m.income)}, spent ${formatINR(m.spent)}`}
              className="group flex h-full min-w-0 flex-1 items-end justify-center gap-1"
            >
              {[
                { v: m.income, cls: 'bg-pastel-2' },
                { v: m.spent, cls: 'bg-text' },
              ].map((b, j) => (
                <span
                  key={j}
                  aria-hidden="true"
                  title={`${label(m.key)} ${j === 0 ? 'income' : 'spent'}: ${compactINR.format(b.v / 100)}`}
                  className={`w-full max-w-5 rounded-t-full transition-opacity ${b.cls} ${isNow ? '' : 'opacity-60 group-hover:opacity-100'}`}
                  style={{ height: height(b.v) }}
                />
              ))}
            </li>
          )
        })}
      </ul>
      <div aria-hidden="true" className="mt-2 flex gap-2 sm:gap-4">
        {months.map((m, i) => (
          <span key={m.key} className="flex min-w-0 flex-1 justify-center">
            <span
              className={`rounded-pill px-2 py-0.5 text-xs ${i === months.length - 1 ? 'bg-text font-semibold text-bg' : 'text-muted'}`}
            >
              {label(m.key)}
            </span>
          </span>
        ))}
      </div>
      <p aria-hidden="true" className="mt-4 flex items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-pastel-2" /> Income
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full bg-text" /> Spent
        </span>
      </p>
    </section>
  )
}

function FlowStat({ label, tone, children }: { label: string; tone: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-bg p-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted">
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${tone}`} />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="mt-1 truncate text-sm font-semibold text-text tabular-nums sm:text-base">{children}</dd>
    </div>
  )
}

export function SpendingCard({ today }: { today: Date }) {
  const { state } = useOrby()
  const from = isoOf(new Date(periodStart(today, state.payday)))
  const to = isoOf(today)
  const expenses = state.txns.filter(t => t.type === 'expense' && t.date >= from && t.date <= to)
  // Top categories by spend; everything else, including the 'other' category, is one "Other" bar.
  const byCategory = new Map<Category, number>()
  for (const t of expenses) byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount)
  const ranked = [...byCategory.entries()].filter(([cat, v]) => v > 0 && cat !== 'other').sort((a, b) => b[1] - a[1])
  const top = ranked.slice(0, TOP_CATEGORIES)
  const topCats = new Set(top.map(([cat]) => cat))
  const rest = [...byCategory.entries()].filter(([cat]) => !topCats.has(cat)).reduce((sum, [, v]) => sum + v, 0)
  const bars: BarItem[] = top.map(([cat, value], i) => ({ label: CATEGORY_LABEL[cat], value, colorClass: PASTELS[i] }))
  if (rest > 0) bars.push({ label: 'Other', value: rest, colorClass: 'bg-muted' })

  return (
    <section aria-labelledby="spending-heading" className={card}>
      <CardHeader id="spending-heading" title="Spending" />
      <p className="text-sm text-muted">Where this pay period&apos;s money went</p>
      <div className="mt-5">
        {bars.length > 0 ? <CategoryBars items={bars} /> : <p className="text-sm text-muted">No expenses this period yet.</p>}
      </div>
    </section>
  )
}

// Today's plan as coloured blocks, matching the planner's colours for each kind.
function TodayCard({ today }: { today: Date }) {
  const { state } = useOrby()
  const todayIso = isoOf(today)
  const rows = [
    ...shiftsBetween(state.schedule, today, today).map(s => ({
      key: `shift-${s.date}`,
      time: `${s.start}–${s.end}`,
      title: 'Work shift',
      fill: 'bg-pastel-4',
      sort: s.start,
    })),
    ...state.planner
      .filter(p => p.date === todayIso)
      .map(p => ({
        key: p.id,
        time: p.start ? (p.end ? `${p.start}–${p.end}` : p.start) : 'All day',
        title: p.title,
        fill: p.kind === 'task' ? 'bg-pastel-2' : p.kind === 'due' ? 'bg-pastel-3' : 'bg-pastel-1',
        sort: p.start ?? '',
      })),
  ].sort((a, b) => a.sort.localeCompare(b.sort))

  return (
    <section aria-labelledby="today-heading" className={card}>
      <CardHeader id="today-heading" title="Today" action={<CardLink href="/planner">Planner</CardLink>} />
      <p className="text-sm text-muted">{dayFmt.format(today)}</p>
      {rows.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-2">
          {rows.map(r => (
            <li key={r.key} className="flex min-w-0 items-stretch gap-3">
              <span className="w-24 shrink-0 pt-2.5 text-xs text-muted tabular-nums">{r.time}</span>
              <span className={`min-w-0 flex-1 rounded-2xl px-3 py-2.5 text-sm font-semibold wrap-break-word text-on-pastel ${r.fill}`}>
                {r.title}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted">Nothing planned today.</p>
      )}
    </section>
  )
}
