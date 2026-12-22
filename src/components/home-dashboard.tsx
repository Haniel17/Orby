'use client'

import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BellRing,
  Check,
  Flame,
  Landmark,
  PiggyBank,
  Puzzle,
  ReceiptText,
  Repeat,
  ShieldCheck,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Avatar, flyFrom } from '@/components/avatar'
import { OrbitMap } from '@/components/orbit-map'
import { DayHero, DayTiles, LifeTiles } from '@/components/orbit-today'
import { OrbitYear } from '@/components/orbit-year'
import { useUndoToast } from '@/components/undo-toast'
import { CategoryBars, type BarItem } from '@/components/bars'
import { smoothPath } from '@/components/line-chart'
import { changeText, kgText, QuickLog, WeightChart } from '@/components/fitness-screen'
import { WishNote } from '@/components/wishlist-screen'
import { MarketClock } from '@/components/market-clock'
import { changeOver, goalProgress, streak, weighsSince } from '@/lib/fitness'
import { Amount } from '@/components/money'
import { dailySpending, monthlyFlow, netWorthTrend } from '@/lib/cashflow'
import { spendingAlerts } from '@/lib/alerts'
import { CATEGORY_LABEL } from '@/lib/categories'
import { formatINR, localToday, netWorth, netWorthInputs, nextPayday, periodStart, safeToSpend } from '@/lib/money'
import { isoOf } from '@/lib/planner'
import { shiftsBetween } from '@/lib/schedule'
import { useOrby } from '@/lib/store'
import { useLinger } from '@/lib/use-linger'
import { moduleOn, type ModuleKey, type OrbyState } from '@/lib/sample-data'
import { SubscriptionReminders } from '@/components/subscriptions'
import { billsWhen, subscriptionReminders } from '@/lib/subscriptions'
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

const VIEWS = ['Today', 'Life', 'Map', 'Year'] as const
type View = (typeof VIEWS)[number]

// Home and Orbit in one page: Today joins the day (ring, garden, habits, plan) with the money, and the other tabs hold
// the slower things. With Orbit off in Settings it is the money dashboard alone, with its own Today and Checklist cards.
export function HomeDashboard() {
  const { state } = useOrby()
  const [picked, setView] = useState<View>('Today')
  const { node, notify } = useUndoToast()
  // Ticks once a minute so the day rolls over at midnight and "next up" keeps up.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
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
  const orbit = on('orbit')
  const view = orbit ? picked : 'Today'
  // Reading lives on Life, so its planet opens that tab first and then goes to it.
  const goTo = (key: string) => {
    if (key === 'read') setView('Life')
    requestAnimationFrame(() => document.getElementById(`orbit-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const week = weekProgress(state.tasks, localNow(now).slice(0, 10))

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
  const moved = trend[trend.length - 1] - trend[0]
  const daily = dailySpending(state.txns, from, isoOf(today))
  const periodDays = Math.round((nextPayday(today, state.payday).getTime() - periodStart(today, state.payday)) / DAY_MS)
  const daysLeft = periodDays - daily.length + 1 // today still counts
  const perDay = safe > 0 ? Math.floor(safe / daysLeft / 100) * 100 : 0

  return (
    <>
      <div className="flex min-w-0 flex-col gap-5">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted">{greeting(now.getHours())}</p>
            <h1 className="text-3xl font-semibold tracking-tight wrap-break-word text-text md:text-4xl">Hello, {firstName}</h1>
          </div>
          <HeaderIcons now={now} tasksOn={on('tasks')} />
        </header>

        {orbit && (
          <div role="group" aria-label="View" className="relative isolate grid w-full grid-cols-4 rounded-pill bg-surface p-1 sm:max-w-md">
            <span
              aria-hidden="true"
              className="glow absolute inset-y-1 left-1 rounded-pill bg-pastel-3 transition-[translate] duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
              style={{ width: 'calc((100% - 0.5rem) / 4)', translate: `${VIEWS.indexOf(view) * 100}% 0` }}
            />
            {VIEWS.map(v => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={`relative z-10 grid h-11 place-items-center rounded-pill text-sm font-semibold transition-colors ${focusRing} ${
                  view === v ? 'text-on-pastel' : 'text-muted hover:text-text'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        {view === 'Life' && <LifeTiles now={now} today={today} notify={notify} />}
        {view === 'Map' && <OrbitMap notify={notify} />}
        {view === 'Year' && <OrbitYear today={today} />}
        {view === 'Today' && (
          <div className="dash-in flex min-w-0 flex-col gap-5">
            {orbit && <DayHero now={now} today={today} onPart={goTo} />}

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
                sub={
                  moved === 0
                    ? 'All you own, less debts'
                    : `${moved > 0 ? 'Up' : 'Down'} ${formatINR(Math.round(Math.abs(moved) / 100) * 100)} in 30 days`
                }
                graph={<Trend values={trend} />}
              >
                <Amount paise={whole(nw.total)} />
              </Tile>
              <Tile
                href="/finance/budgets"
                label="Safe to spend"
                tone="bg-pastel-2"
                Icon={ShieldCheck}
                sub={perDay > 0 ? `${formatINR(perDay)} a day until ${payday}` : `Until payday, ${payday}`}
                graph={<PeriodTrack total={periodDays} day={daily.length} />}
              >
                <Amount paise={whole(safe)} />
              </Tile>
              <Tile
                href="/finance/analytics"
                label="Spent since payday"
                tone="bg-pastel-1"
                Icon={ArrowUpRight}
                sub={topCategory ? `Most on ${CATEGORY_LABEL[topCategory].toLowerCase()}` : 'Nothing spent yet'}
                graph={<DayBars values={daily} />}
              >
                <Amount paise={whole(spent)} />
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
                  <Amount paise={whole(Math.abs(kept))} />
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

            <SubscriptionReminders />

            {orbit && <DayTiles now={now} today={today} notify={notify} />}

            <div
              className={`grid gap-5 md:gap-6 [&>section]:h-full ${orbit ? 'md:auto-cols-fr md:grid-flow-col' : 'md:grid-cols-2 xl:grid-cols-4'}`}
            >
              {/* One "your day" card on phones; from 768px its parts are cards of their own in this grid. */}
              <div className="flex flex-col divide-y divide-border overflow-hidden rounded-card bg-surface empty:hidden md:contents md:divide-y-0 [&>section]:rounded-none md:[&>section]:h-full md:[&>section]:rounded-card">
                {on('planner') && !orbit && <TodayCard today={today} />}
                {on('tasks') && !orbit && <ChecklistCard now={localNow(now)} />}
                <ComingUpCard today={today} />
              </div>
              {on('wishlist') && <WishNote />}
            </div>

            {/* Side by side from 1024px. Market timings stay on Investments for phones, where Home is kept short. */}
            <div className="grid gap-5 empty:hidden lg:grid-cols-2 [&>*]:min-w-0">
              {on('fitness') && <FitnessCard today={isoOf(today)} />}
              {on('investments') && (
                <div
                  className={`hidden md:block [&>section]:flex [&>section]:h-full [&>section]:flex-col [&>section]:justify-between ${on('fitness') ? '' : 'lg:col-span-2'}`}
                >
                  <MarketClock />
                </div>
              )}
            </div>

            <Link
              href="/play"
              className={`flex min-w-0 items-center gap-4 rounded-card bg-pastel-2 px-4 py-3.5 text-on-pastel md:p-5 transition-transform active:scale-[0.99] ${focusRing}`}
            >
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-xl md:size-12 md:rounded-2xl bg-on-pastel text-pastel-2"
              >
                <Puzzle className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold md:text-lg">Today’s Trail</span>
                <span className="block truncate text-sm opacity-80">Daily puzzle · see who’s fastest</span>
              </span>
              <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
            </Link>
          </div>
        )}
      </div>
      {node}
    </>
  )
}

// Whole rupees, so a tile shows the full amount on a small phone; Finance has the paise.
const whole = (paise: number) => Math.floor(paise / 100) * 100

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
        <span aria-hidden="true" className="block h-12 md:h-14">
          {graph}
        </span>
        <span className="truncate text-xs opacity-70">{sub}</span>
      </Link>
    </li>
  )
}

// The tile graphs: drawn in the tile's own ink, so they suit every pastel in light and dark. They grow in once
// (globals.css, .tile-*), and the figures beside them carry the meaning for screen readers, so they are hidden from them.

// A smooth line over a fill that fades out downwards, ending in a dot for today.
function Trend({ values }: { values: number[] }) {
  const fade = useId()
  const lo = Math.min(...values)
  const span = Math.max(...values) - lo
  const y = (v: number) => (span === 0 ? 22 : 37 - ((v - lo) / span) * 32)
  const pts = values.map((v, i): [number, number] => [(i / (values.length - 1)) * 100, y(v)])
  const line = smoothPath(pts)
  return (
    <span className="relative block size-full">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="tile-reveal size-full overflow-visible">
        <defs>
          <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.24" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L100 40 L0 40 Z`} fill={`url(#${fade})`} />
        <path
          d={line}
          className="fill-none stroke-current"
          strokeWidth="2.25"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="tile-pop absolute right-0 size-2.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-current ring-4 ring-current/15"
        style={{ top: `${(pts[pts.length - 1][1] / 40) * 100}%` }}
      />
    </span>
  )
}

// The pay period as a track: the days gone filled in, a knob on today, a notch at each week, the days left to go.
function PeriodTrack({ total, day }: { total: number; day: number }) {
  const at = total <= 1 ? 100 : ((day - 1) / (total - 1)) * 100
  return (
    <span className="flex size-full flex-col justify-end gap-2">
      <span className="flex justify-between text-[11px] font-semibold tabular-nums">
        <span className="opacity-70">
          Day {day} of {total}
        </span>
        <span>{total - day === 0 ? 'Payday tomorrow' : `${total - day + 1} days left`}</span>
      </span>
      <span className="relative block h-2.5 rounded-full bg-current/12">
        <span className="tile-grow-x absolute inset-y-0 left-0 rounded-full bg-current/45" style={{ width: `${at}%` }} />
        {Array.from({ length: Math.floor((total - 1) / 7) }, (_, w) => (
          <span
            key={w}
            className="absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current/40"
            style={{ left: `${(((w + 1) * 7) / (total - 1)) * 100}%` }}
          />
        ))}
        <span
          className="tile-pop absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-current bg-pastel-2"
          style={{ left: `${at}%` }}
        />
      </span>
    </span>
  )
}

// Spending per day since payday: soft capsules on faint full-height lanes, today's in full ink.
function DayBars({ values }: { values: number[] }) {
  const max = Math.max(...values, 1)
  const gap = values.length > 20 ? 'gap-[2px]' : 'gap-1'
  return (
    <span className={`flex size-full items-end ${gap}`}>
      {values.map((v, i) => (
        <span key={i} className="relative flex h-full min-w-0 flex-1 items-end rounded-full bg-current/8">
          <span
            className={`tile-bar w-full rounded-full bg-current ${i === values.length - 1 ? '' : 'opacity-50'}`}
            style={{ height: `${v > 0 ? Math.max(12, (v / max) * 100) : 0}%`, ['--i' as string]: i }}
          />
        </span>
      ))}
    </span>
  )
}

// Six months side by side, this month last and in bold: what came in (solid) beside what went out (faint).
function InAndOut({ months }: { months: { key: string; income: number; spent: number }[] }) {
  const max = Math.max(...months.flatMap(m => [m.income, m.spent]), 1)
  const h = (v: number, i: number) => ({ height: `${v > 0 ? Math.max(8, (v / max) * 100) : 0}%`, ['--i' as string]: i })
  return (
    <span className="flex size-full items-end gap-2">
      {months.map((m, i) => (
        <span key={m.key} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1">
          <span className="flex min-h-0 w-full flex-1 items-end justify-center gap-[3px]">
            <span style={h(m.income, i * 2)} className="tile-bar w-full max-w-2 rounded-full bg-current" />
            <span style={h(m.spent, i * 2 + 1)} className="tile-bar w-full max-w-2 rounded-full bg-current opacity-35" />
          </span>
          <span className={`text-[10px] leading-none ${i === months.length - 1 ? 'font-bold' : 'opacity-60'}`}>
            {shortMonth.format(new Date(`${m.key}-01T00:00:00Z`)).slice(0, 1)}
          </span>
        </span>
      ))}
    </span>
  )
}

// Weight at a glance: the latest weigh-in, its month's change, the streak and goal, and the month's line, which a
// pointer or finger can run along. Until today is logged it carries the one-row weigh-in, so Home is enough most days.
function FitnessCard({ today }: { today: string }) {
  const { state } = useOrby()
  const all = state.weights ?? []
  const latest = all[all.length - 1]
  const month = weighsSince(all, today, 30)
  const moved = changeOver(all, today, 30)
  const days = streak(all, today)
  const goal = state.weightGoal
  const progress = goalProgress(all, goal)
  const loggedToday = latest?.date === today
  return (
    <section aria-labelledby="fitness-heading" className="flex flex-col rounded-card bg-surface p-5 md:p-6">
      <CardHeader
        id="fitness-heading"
        title="Fitness"
        action={<CardLink href="/fitness">{all.length > 0 ? 'See progress' : 'Open'}</CardLink>}
      />
      <div className="mt-3 grid flex-1 gap-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-end lg:grid-cols-1 lg:content-between xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] xl:content-stretch">
        <div className="flex min-w-0 flex-col gap-3">
          {latest ? (
            <div>
              <p className="text-4xl font-bold tracking-tight text-text tabular-nums">{kgText(latest.kg)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
                {moved !== undefined && <span className="font-semibold text-text">{changeText(moved)} in 30 days</span>}
                {days > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Flame aria-hidden="true" className="size-3.5" />
                    {days}-day streak
                  </span>
                )}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted">Weigh in once a day and your progress line builds here.</p>
          )}
          {goal !== undefined && progress !== undefined && (
            <div className="flex flex-col gap-1.5">
              <span className="flex justify-between text-xs font-medium text-muted">
                <span>Goal {kgText(goal)}</span>
                <span className="tabular-nums">{Math.round(progress * 100)}%</span>
              </span>
              <span className="block h-2 rounded-full bg-surface-2">
                <span className="tile-grow-x block h-full rounded-full bg-success" style={{ width: `${Math.round(progress * 100)}%` }} />
              </span>
            </div>
          )}
          {loggedToday ? (
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-success">
              <Check aria-hidden="true" className="size-4" />
              Logged today
            </p>
          ) : (
            <QuickLog compact />
          )}
        </div>
        {month.length > 1 ? (
          <WeightChart weighs={month} goal={goal} compact />
        ) : (
          <div className="hidden h-28 place-items-center rounded-2xl border border-dashed border-border text-sm text-muted md:grid">
            Your line starts after two weigh-ins
          </div>
        )}
      </div>
    </section>
  )
}

type Notice = { id: string; href: string; title: string; detail: string; Icon: LucideIcon }

// What wants attention now: spending alerts (budgets nearly used or over, bills due, a big spend; lib/alerts.ts), task
// reminders that have gone off, open tasks due today or late, and subscriptions about to bill. The bell opens them in a small panel; each one goes to where it can be dealt with.
function notices(state: OrbyState, now: Date, tasksOn: boolean): Notice[] {
  const at = localNow(now)
  const today = at.slice(0, 10)
  const tasks: Notice[] = !tasksOn
    ? []
    : state.tasks
        .filter(t => !t.done && (reminderStatus(t, at) === 'due' || (t.due !== undefined && t.due <= today)))
        .map(t => ({
          id: `task-${t.id}`,
          href: '/tasks',
          title: t.title,
          detail: reminderStatus(t, at) === 'due' ? 'Reminder' : t.due === today ? 'Due today' : 'Overdue',
          Icon: BellRing,
        }))
  const subs = subscriptionReminders(state, localToday()).map(r => ({
    id: `sub-${r.id}`,
    href: '/finance/subscriptions',
    title: r.name,
    detail: `Bills ${billsWhen(r.daysLeft)} · ${formatINR(r.amount)}`,
    Icon: Repeat,
  }))
  const alerts = spendingAlerts(state, localToday()).map(a => ({
    id: a.key,
    href: a.href,
    title: a.title,
    detail: a.detail,
    Icon: a.kind === 'low' ? Wallet : a.kind === 'budget' ? PiggyBank : a.kind === 'bill' ? ReceiptText : Zap,
  }))
  return [...alerts, ...tasks, ...subs]
}

// The bell, and its notifications dropped out of it like the phone menu fans out of its button (globals.css .bell-*):
// the bell rings, the page dims, and each notice falls into place as its own card, one after another. Closing lifts
// them back into the bell, last first.
function HeaderIcons({ now, tasksOn }: { now: Date; tasksOn: boolean }) {
  const { state } = useOrby()
  const [open, setOpen] = useState(false)
  const shown = useLinger(open, 320)
  const panelId = useId()
  const list = notices(state, now, tasksOn)

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  const cards: ReactNode[] = [
    <p key="head" className="bell-glass rounded-pill px-4 py-2 text-sm font-semibold text-text">
      Notifications
      {list.length > 0 && <span className="font-medium text-muted"> · {list.length}</span>}
    </p>,
    ...(list.length === 0
      ? [
          <p key="none" className="bell-glass w-full rounded-2xl px-4 py-3.5 text-sm text-muted">
            You&apos;re all caught up.
          </p>,
        ]
      : list.map(n => (
          <Link
            key={n.id}
            href={n.href}
            onClick={() => setOpen(false)}
            className={`bell-glass flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 transition-transform active:scale-[0.98] ${focusRing}`}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-text">
              <n.Icon aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-text">{n.title}</span>
              <span className="block truncate text-xs text-muted">{n.detail}</span>
            </span>
          </Link>
        ))),
  ]

  return (
    // The cards hang from the whole group, so they line up with the page's right edge and never run off a phone.
    <div className="relative flex shrink-0 items-center gap-2">
      {shown && (
        <div
          aria-hidden="true"
          data-closing={!open || undefined}
          onClick={() => setOpen(false)}
          className="bell-backdrop fixed inset-0 z-40 bg-black/25 backdrop-blur-[3px]"
        />
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={list.length > 0 ? `Notifications, ${list.length} new` : 'Notifications'}
        onClick={() => setOpen(v => !v)}
        className={`relative grid size-11 place-items-center rounded-full bg-surface text-text transition-colors hover:bg-surface-2 ${open ? 'z-50' : ''} ${focusRing}`}
      >
        <Bell aria-hidden="true" className={`size-5 ${open ? 'bell-ring' : ''}`} />
        {list.length > 0 && (
          <span aria-hidden="true" className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-danger ring-2 ring-surface" />
        )}
      </button>
      <Link href="/profile" aria-label="Open your profile" onClick={e => flyFrom(e.currentTarget)} className={`rounded-full ${focusRing}`}>
        <Avatar size={44} />
      </Link>
      {shown && (
        <ul
          id={panelId}
          aria-label="Notifications"
          data-closing={!open || undefined}
          inert={!open}
          className="bell-stack absolute top-full right-0 z-50 mt-3 flex w-80 max-w-[calc(100vw-2rem)] flex-col items-end gap-2"
          style={{ '--n': cards.length } as CSSProperties}
        >
          {cards.map((c, i) => (
            <li key={i} className="bell-card flex w-full justify-end" style={{ '--i': i } as CSSProperties}>
              {c}
            </li>
          ))}
        </ul>
      )}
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
                <span translate="no" className={`min-w-0 flex-1 truncate text-sm ${t.done ? 'text-muted line-through' : 'text-text'}`}>
                  {t.title}
                </span>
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
                <p translate="no" className="truncate text-sm font-medium text-text">
                  {d.name}
                </p>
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
    ...(moduleOn(state.modules, 'work') ? shiftsBetween(state.schedule, today, today, state.holidays) : []).map(s => ({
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
