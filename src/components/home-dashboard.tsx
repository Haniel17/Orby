'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  Landmark,
  PiggyBank,
  Puzzle,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '@/components/avatar'
import { CategoryBars, type BarItem } from '@/components/bars'
import { MarketClock } from '@/components/market-clock'
import { Amount } from '@/components/money'
import { dailySpending, monthlyFlow, netWorthTrend } from '@/lib/cashflow'
import { CATEGORY_LABEL } from '@/lib/categories'
import { formatINR, localToday, netWorth, netWorthInputs, nextPayday, periodStart, safeToSpend } from '@/lib/money'
import { isoOf } from '@/lib/planner'
import { shiftsBetween } from '@/lib/schedule'
import { useOrby } from '@/lib/store'
import { moduleOn, type ModuleKey } from '@/lib/sample-data'
import { SubscriptionReminders } from '@/components/subscriptions'
import { HeroTile, ProgressTile, TileRow, TileSection } from '@/components/tiles'
import { localNow, reminderStatus, sortTasks, weekProgress } from '@/lib/tasks'
import type { Category } from '@/lib/types'
import { upcomingDues } from '@/lib/upcoming'

const PASTELS = ['bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']
const TOP_CATEGORIES = 4
const COMING_SHOWN = 4
const CHECKLIST_SHOWN = 4
const GOALS_SHOWN = 6
const FLOW_MONTHS = 6
const FLOW_BAR_PX = 176
const DAY_MS = 86_400_000

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const card = 'min-w-0 rounded-card bg-surface p-5'
const utc = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' })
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
  const on = (k: ModuleKey) => moduleOn(state.modules, k)
  const week = weekProgress(state.tasks, localNow(now).slice(0, 10))
  const remindersDue = !on('tasks') ? 0 : state.tasks.filter(t => reminderStatus(t, localNow(now)) === 'due').length

  // This pay period's spending and its biggest category, and this month's income against spending.
  const from = isoOf(new Date(periodStart(today, state.payday)))
  const spentNow = new Map<Category, number>()
  for (const t of state.txns)
    if (t.type === 'expense' && t.date >= from && t.date <= isoOf(today))
      spentNow.set(t.category, (spentNow.get(t.category) ?? 0) + t.amount)
  const spent = [...spentNow.values()].reduce((a, b) => a + b, 0)
  const topCategory = [...spentNow.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
  const months = monthlyFlow(state.txns, today, FLOW_MONTHS)
  const month = months[months.length - 1]
  const kept = month.income - month.spent

  // The graphs: net worth over 30 days, this pay period day by day, spending per day, and six months of in and out.
  const trend = netWorthTrend(nw.total, state.txns, on('debts') ? state.debts : [], today, 30)
  const daily = dailySpending(state.txns, from, isoOf(today))
  const periodDays = Math.round((nextPayday(today, state.payday).getTime() - periodStart(today, state.payday)) / DAY_MS)
  const daysLeft = periodDays - daily.length + 1 // today still counts
  const perDay = safe > 0 ? Math.floor(safe / daysLeft / 100) * 100 : 0

  return (
    <div className="dash-in flex min-w-0 flex-col gap-5">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{greeting(now.getHours())}</p>
          <h1 className="text-3xl font-semibold tracking-tight wrap-break-word text-text md:text-4xl">Hello, {firstName}</h1>
        </div>
        <HeaderIcons remindersDue={remindersDue} />
      </header>

      <div className="grid gap-5 empty:hidden lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        {on('tasks') && (
          <HeroTile
            label={week.label}
            done={week.done}
            total={week.total}
            unit="tasks done"
            href="/tasks"
            action={week.total === 0 ? 'Add a task' : 'Keep going'}
          />
        )}
        {on('goals') && state.goals.length > 0 && (
          <TileSection id="goals-heading" title="Savings goals" href="/finance/goals">
            <TileRow>
              {state.goals.slice(0, GOALS_SHOWN).map(g => (
                <ProgressTile
                  key={g.id}
                  href="/finance/goals"
                  chip={g.saved >= g.target ? 'Reached' : 'Saving'}
                  chipTone={g.saved >= g.target ? 'bg-success' : 'bg-pastel-1'}
                  title={g.name}
                  sub={`${formatINR(g.saved)} of ${formatINR(g.target)}`}
                  done={g.saved}
                  total={g.target}
                />
              ))}
            </TileRow>
          </TileSection>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 md:gap-4">
        <Tile
          href="/finance"
          label="Net worth"
          tone="bg-pastel-3"
          Icon={Landmark}
          sub="All you own, less debts"
          graph={<Trend values={trend} />}
        >
          <Amount paise={nw.total} />
        </Tile>
        <Tile
          href="/finance/budgets"
          label="Safe to spend"
          tone="bg-pastel-2"
          Icon={ShieldCheck}
          sub={perDay > 0 ? `${formatINR(perDay)} a day until ${payday}` : `Until payday, ${payday}`}
          graph={<PeriodDays total={periodDays} gone={daily.length - 1} />}
        >
          <Amount paise={safe} />
        </Tile>
        <Tile
          href="/finance/analytics"
          label="Spent since payday"
          tone="bg-pastel-1"
          Icon={ArrowUpRight}
          sub={topCategory ? `Most on ${CATEGORY_LABEL[topCategory].toLowerCase()}` : 'Nothing spent yet'}
          graph={<DayBars values={daily} />}
        >
          <Amount paise={spent} />
        </Tile>
        <Tile
          href="/finance/analytics"
          label="Kept this month"
          tone="bg-pastel-4"
          Icon={PiggyBank}
          sub={`${formatINR(month.income)} came in`}
          graph={<InAndOut months={months} />}
        >
          <span className={kept < 0 ? 'text-danger' : undefined}>
            {kept < 0 ? '−' : ''}
            <Amount paise={Math.abs(kept)} />
          </span>
        </Tile>
      </ul>

      <div className="grid grid-cols-2 gap-2.5 sm:flex sm:gap-3">
        <Link
          href="/finance?add=expense"
          className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-pill bg-text px-5 text-sm font-semibold text-bg ${focusRing}`}
        >
          <ArrowUpRight aria-hidden="true" className="size-4" />
          Add expense
        </Link>
        <Link
          href="/finance?add=income"
          className={`inline-flex min-h-12 items-center justify-center gap-1.5 rounded-pill bg-surface px-5 text-sm font-semibold text-text hover:bg-surface-2 ${focusRing}`}
        >
          <ArrowDownLeft aria-hidden="true" className="size-4" />
          Add income
        </Link>
      </div>

      {on('investments') && <MarketClock />}

      <Link
        href="/play"
        className={`flex min-w-0 items-center gap-4 rounded-card bg-pastel-2 p-5 text-on-pastel transition-transform active:scale-[0.99] ${focusRing}`}
      >
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-on-pastel text-pastel-2">
          <Puzzle className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">Today’s Trail</span>
          <span className="block text-sm">Join every square in number order. See who’s fastest.</span>
        </span>
        <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
      </Link>

      <SubscriptionReminders />

      <div className="grid gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3 [&>section]:h-full">
        {on('planner') && <TodayCard today={today} />}
        {on('tasks') && <ChecklistCard now={localNow(now)} />}
        <ComingUpCard today={today} />
      </div>
    </div>
  )
}

// One figure on a pastel card that opens the page behind it; it lifts a little under the pointer. The icon shows from
// 640px, where the label has room beside it.
function Tile({
  href,
  label,
  tone,
  Icon,
  sub,
  graph,
  children,
}: {
  href: string
  label: string
  tone: string
  Icon: LucideIcon
  sub: string
  graph: ReactNode
  children: ReactNode
}) {
  return (
    <li className="min-w-0">
      <Link
        href={href}
        className={`flex h-full min-w-0 flex-col gap-3 rounded-card p-4 text-on-pastel transition-[translate,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(0_0_0/0.45)] active:scale-[0.98] md:p-5 ${tone} ${focusRing}`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-semibold">{label}</span>
          <span aria-hidden="true" className="hidden size-7 shrink-0 place-items-center rounded-full bg-on-pastel/10 sm:grid">
            <Icon className="size-3.5" />
          </span>
        </span>
        <span className="truncate text-2xl font-bold tracking-tight tabular-nums md:text-3xl">{children}</span>
        <span aria-hidden="true" className="block h-9 md:h-10">
          {graph}
        </span>
        <span className="truncate text-xs opacity-70">{sub}</span>
      </Link>
    </li>
  )
}

// The tile graphs: small, drawn in the tile's own ink, stretched to the tile's width. The figures beside them carry the
// meaning for screen readers, so the graphs are hidden from them.

// A line with a soft fill under it; a flat line when nothing changed.
function Trend({ values }: { values: number[] }) {
  const lo = Math.min(...values)
  const span = Math.max(...values) - lo
  const y = (v: number) => (span === 0 ? 20 : 36 - ((v - lo) / span) * 32)
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`).join(' ')
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="size-full overflow-visible">
      <polygon points={`0,40 ${pts} 100,40`} className="fill-current opacity-10" />
      <polyline
        points={pts}
        className="fill-none stroke-current"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

// One block per day of the pay period: the days gone are solid, today is marked, the days left are faint.
function PeriodDays({ total, gone }: { total: number; gone: number }) {
  return (
    <span className="flex size-full items-end gap-[2px]">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`min-w-0 flex-1 rounded-[2px] bg-current ${i < gone ? 'h-1/2 opacity-60' : i === gone ? 'h-full' : 'h-1/2 opacity-15'}`}
        />
      ))}
    </span>
  )
}

// Spending per day since payday, today's bar in full ink.
function DayBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1)
  return (
    <span className="flex size-full items-end gap-[2px]">
      {values.map((v, i) => (
        <span
          key={i}
          style={{ height: `${Math.max(6, (v / max) * 100)}%` }}
          className={`min-w-0 flex-1 rounded-[2px] bg-current ${i === values.length - 1 ? '' : v > 0 ? 'opacity-50' : 'opacity-15'}`}
        />
      ))}
    </span>
  )
}

// Six months side by side: what came in (solid) and what went out (faint), this month last.
function InAndOut({ months }: { months: { key: string; income: number; spent: number }[] }) {
  const max = Math.max(...months.flatMap(m => [m.income, m.spent]), 1)
  const h = (v: number) => ({ height: `${Math.max(6, (v / max) * 100)}%` })
  return (
    <span className="flex size-full items-end gap-1.5">
      {months.map(m => (
        <span key={m.key} className="flex h-full min-w-0 flex-1 items-end gap-[2px]">
          <span style={h(m.income)} className="min-w-0 flex-1 rounded-[2px] bg-current" />
          <span style={h(m.spent)} className="min-w-0 flex-1 rounded-[2px] bg-current opacity-35" />
        </span>
      ))}
    </span>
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
    ...(moduleOn(state.modules, 'work') ? shiftsBetween(state.schedule, today, today) : []).map(s => ({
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
