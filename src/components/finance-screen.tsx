'use client'

import { Suspense, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Check,
  ChevronDown,
  Coins,
  Minus,
  Fuel,
  House,
  Repeat,
  ShoppingBag,
  Tag,
  Train,
  TrendingDown,
  TrendingUp,
  Utensils,
  Wine,
  type LucideIcon,
} from 'lucide-react'
import { AccountCarousel } from '@/components/account-carousel'
import { AddExpenseSheet, type EntryKind } from '@/components/add-expense-sheet'
import { LineChart, type LinePoint, type LineSeries } from '@/components/line-chart'
import { Amount } from '@/components/money'
import { CATEGORY_LABEL } from '@/lib/categories'
import {
  accountBalance,
  debtDues,
  formatINR,
  localToday,
  netWorth,
  netWorthInputs,
  nextOccurrence,
  nextPayday,
  periodOccurrences,
  periodStart,
  wouldOverdraw,
  type Occurrence,
} from '@/lib/money'
import { useOrby } from '@/lib/store'
import type { Category, Debt, FixedCommitment, Transaction } from '@/lib/types'

const DAY_MS = 86_400_000
const PAGE_SIZE = 30

const GROUPS: { group: FixedCommitment['group']; label: string }[] = [
  { group: 'rent', label: 'Rent' },
  { group: 'travel', label: 'Travel' },
  { group: 'subscriptions', label: 'Subscriptions' },
]

const DEBT_KIND: Record<'loan' | 'credit-card' | 'emi', string> = { loan: 'Loan', 'credit-card': 'Credit card', emi: 'EMI' }

const CATEGORY_ICON: Record<Category, LucideIcon> = {
  petrol: Fuel,
  food: Utensils,
  'going-out': Wine,
  shopping: ShoppingBag,
  travel: Train,
  rent: House,
  subscriptions: Repeat,
  salary: Banknote,
  'extra-income': Coins,
  other: Tag,
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const longDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const fmtDay = (isoDate: string) => dayFormat.format(new Date(`${isoDate}T00:00:00Z`))

function dueText(days: number): string {
  if (days < 0) return 'Overdue'
  if (days === 0) return 'Due today'
  return `Due in ${days} ${days === 1 ? 'day' : 'days'}`
}

export function FinanceScreen() {
  const { state } = useOrby()
  // The selected card drives both the carousel and the transactions list.
  const [selectedId, setSelectedId] = useState(() => state.accounts[0]?.id ?? '')
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
      <h1 className="sr-only">Finance</h1>
      <Suspense fallback={null}>
        <QuickAddSheet />
      </Suspense>
      <div className="flex min-w-0 flex-col gap-6">
        <NetWorthHeader />
        <QuickActions />
        <MyCards selectedId={selectedId} onSelect={setSelectedId} />
        <TransactionsCard key={selectedId} selectedId={selectedId} />
      </div>
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <AnalyticsCard />
        <CommitmentsCard />
        <DebtsCard />
      </div>
    </div>
  )
}

// The sheet is driven by the URL: /finance?add=expense or ?add=income. Reading the query needs a Suspense boundary.
function QuickAddSheet() {
  const router = useRouter()
  const add = useSearchParams().get('add')
  const kind: EntryKind | null = add === 'expense' || add === 'income' || add === 'transfer' ? add : null
  return <AddExpenseSheet kind={kind} onClose={() => router.replace('/finance', { scroll: false })} />
}

function Card({ id, title, children, className = '' }: { id?: string; title: string; children: ReactNode; className?: string }) {
  const headingId = `${id ?? title.toLowerCase().replace(/\s+/g, '-')}-heading`
  return (
    <section id={id} aria-labelledby={headingId} className={`min-w-0 scroll-mt-6 rounded-card bg-surface p-5 ${className}`}>
      <h2 id={headingId} className="text-lg font-semibold text-text">
        {title}
      </h2>
      {children}
    </section>
  )
}

// Net worth leads the page as a plain headline, as in the reference; the breakdown opens beneath it.
function NetWorthHeader() {
  const { state } = useOrby()
  const [open, setOpen] = useState(false)
  const today = localToday()
  const nw = netWorth({
    accounts: state.accounts,
    txns: state.txns,
    ...netWorthInputs(state),
    usdInr: state.usdInr.rate,
  })
  const p = nw.parts
  const rows: { label: string; value: ReactNode; danger?: boolean }[] = [{ label: 'Accounts', value: <Amount paise={p.accounts} /> }]
  if (state.modules.investments) {
    rows.push(
      { label: 'Fixed deposits', value: <Amount paise={p.fds} /> },
      { label: 'Indian stocks', value: <Amount paise={p.inStocks} /> },
      {
        label: 'US stocks',
        value: (
          <>
            <Amount cents={p.usStocksUsd} /> · <Amount paise={p.usStocks} />
          </>
        ),
      },
      { label: 'Mutual funds', value: <Amount paise={p.mutualFunds} /> },
    )
  }
  if (state.modules.debts) rows.push({ label: 'Debts', value: <>− <Amount paise={p.debts} /></>, danger: true })
  // Paise sit smaller and quieter than the rupees.
  const text = formatINR(nw.total)
  const dot = text.lastIndexOf('.')
  const whole = dot === -1 ? text : text.slice(0, dot)
  const fraction = dot === -1 ? '' : text.slice(dot)

  return (
    <section aria-labelledby="net-worth-heading" className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="net-worth-heading" className="text-sm font-medium text-muted">
            Net worth
          </h2>
          <p className="mt-1.5 text-[clamp(2.25rem,11vw,3.25rem)] leading-none font-bold tracking-tight whitespace-nowrap text-text tabular-nums">
            {whole}
            {fraction && <span className="text-[0.5em] font-semibold text-muted">{fraction}</span>}
          </p>
          <p className="mt-3 text-xs text-muted">
            USD rate {state.usdInr.rate.toFixed(2)} · {longDate.format(new Date(`${state.usdInr.date}T00:00:00Z`))}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="net-worth-breakdown"
          onClick={() => setOpen(v => !v)}
          className="grid size-11 shrink-0 place-items-center rounded-pill bg-surface text-text transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="sr-only">{open ? 'Hide breakdown' : 'Show breakdown'}</span>
          <ChevronDown aria-hidden="true" className={`size-5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div id="net-worth-breakdown" hidden={!open} className="mt-4 rounded-card bg-surface p-5 text-text">
        <ul className="flex flex-col divide-y divide-border">
          {rows.map(r => (
            <li key={r.label} className="flex min-w-0 items-center justify-between gap-4 py-2.5 text-sm">
              <span className="text-muted">{r.label}</span>
              <span className={`text-right font-semibold tabular-nums ${r.danger ? 'text-danger' : ''}`}>{r.value}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          Fixed deposits at principal. US stocks converted at the rate above. As of {longDate.format(today)}.
        </p>
      </div>
    </section>
  )
}

const ACTIONS: { href: string; label: string; sr?: string; Icon: LucideIcon }[] = [
  { href: '/finance?add=transfer', label: 'Transfer', Icon: ArrowLeftRight },
  { href: '/finance?add=income', label: 'Income', sr: 'Add ', Icon: ArrowDownLeft },
  { href: '/finance?add=expense', label: 'Expense', sr: 'Add ', Icon: ArrowUpRight },
]

// Pills with an icon disc, three across as in the reference.
function QuickActions() {
  return (
    <nav aria-label="Quick actions" className="grid grid-cols-3 gap-2">
      {ACTIONS.map(({ href, label, sr, Icon }) => (
        <Link
          key={href}
          href={href}
          scroll={false}
          className="flex h-12 min-w-0 items-center gap-1.5 rounded-pill bg-surface py-1 pr-2.5 pl-1 text-[0.8125rem] font-semibold whitespace-nowrap text-text min-[400px]:gap-2 min-[400px]:pr-4 min-[400px]:text-sm transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-on-accent min-[400px]:size-10">
            <Icon aria-hidden="true" className="size-4" />
          </span>
          <span className="min-w-0 truncate">
            {sr && <span className="sr-only">{sr}</span>}
            {label}
          </span>
        </Link>
      ))}
    </nav>
  )
}

function MyCards({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string) => void }) {
  const { state } = useOrby()
  const accounts = state.accounts.map(a => ({ ...a, balance: accountBalance(a, state.txns) }))
  const total = accounts.reduce((sum, a) => sum + a.balance, 0)
  const selected = accounts.find(a => a.id === selectedId) ?? accounts[0]

  return (
    <section id="accounts" aria-labelledby="accounts-heading" className="min-w-0 scroll-mt-6">
      <div className="mb-3 flex min-w-0 items-baseline justify-between gap-3">
        <h2 id="accounts-heading" className="text-lg font-semibold text-text">
          My cards
        </h2>
        <p className="min-w-0 truncate text-sm text-muted">
          Total <Amount paise={total} className="font-semibold text-text" />
        </p>
      </div>
      {selected ? (
        <AccountCarousel accounts={accounts} selectedId={selected.id} onSelect={onSelect} />
      ) : (
        <p className="rounded-card bg-surface p-5 text-sm text-muted">No accounts yet.</p>
      )}
    </section>
  )
}

// A due with no occurrence in the period still gets one row, showing its next due date with nothing to mark.
const withNextSlot = (occurrences: Occurrence[]): (Occurrence | undefined)[] => (occurrences.length > 0 ? occurrences : [undefined])

function CommitmentsCard() {
  const { state } = useOrby()
  const today = localToday()
  return (
    <Card id="fixed" title="Fixed this month">
      <div className="mt-4 flex flex-col gap-5">
        {GROUPS.map(({ group, label }) => {
          const items = state.commitments.filter(c => c.group === group)
          if (items.length === 0) return null
          return (
            <div key={group}>
              <h3 className="text-sm font-semibold text-muted">{label}</h3>
              <ul className="mt-2 flex flex-col divide-y divide-border">
                {items.flatMap(c =>
                  withNextSlot(periodOccurrences(c.dueDay, today, state.payday)).map(o => (
                    <CommitmentRow key={`${c.id}-${o?.month ?? 'next'}`} c={c} occurrence={o} today={today} />
                  )),
                )}
              </ul>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function CommitmentRow({ c, occurrence, today }: { c: FixedCommitment; occurrence?: Occurrence; today: Date }) {
  const { state, confirmPaid } = useOrby()
  const [changing, setChanging] = useState(false)
  const [picked, setPicked] = useState(c.accountId)
  const payFrom = changing ? picked : c.accountId
  const account = state.accounts.find(a => a.id === c.accountId)
  const chosen = state.accounts.find(a => a.id === payFrom)
  const paidFrom = occurrence ? c.paid[occurrence.month] : undefined
  const due = occurrence?.date ?? nextOccurrence(c.dueDay, nextPayday(today, state.payday).getTime())
  const daysLeft = Math.round((due - Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) / DAY_MS)
  const paidAccount = state.accounts.find(a => a.id === paidFrom)
  const short = chosen !== undefined && wouldOverdraw(chosen, state.txns, c.amount)

  return (
    <li className="flex min-w-0 flex-col gap-3 py-4">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text" title={c.name}>
            {c.name}
          </p>
          <p className="text-xs text-muted">
            {occurrence ? 'Due' : 'Next due'} {dayFormat.format(new Date(due))} · pays from{' '}
            <span title={account?.nickname}>{account?.nickname ?? 'an account'}</span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <Amount paise={c.amount} className="block font-semibold whitespace-nowrap text-text" />
          {paidFrom !== undefined ? (
            <p className="flex items-center justify-end gap-1 text-xs font-medium text-success">
              <Check aria-hidden="true" className="size-3.5" />
              Paid
            </p>
          ) : (
            occurrence && <p className={`text-xs font-medium ${daysLeft < 0 ? 'text-danger' : 'text-muted'}`}>{dueText(daysLeft)}</p>
          )}
        </div>
      </div>

      {!occurrence ? null : paidFrom !== undefined ? (
        <p className="text-xs text-muted">Paid from {paidAccount?.nickname ?? 'an account'} this month.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {changing && (
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted">
              Pay {c.name} from this month
              <select
                value={payFrom}
                onChange={e => setPicked(e.target.value)}
                className="w-full rounded-2xl bg-surface-2 px-3 py-2 text-sm text-text"
              >
                {state.accounts.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.nickname}
                    {a.last4 ? ` (•••• ${a.last4})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {short && <p className="text-xs text-warning">{chosen?.nickname} may not cover this payment.</p>}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => confirmPaid(c.id, payFrom, occurrence.month)}
              className="inline-flex h-10 items-center rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent transition-opacity active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Mark paid
              <span className="sr-only"> for {c.name}</span>
            </button>
            <button
              type="button"
              aria-expanded={changing}
              onClick={() => {
                setChanging(v => !v)
                setPicked(c.accountId)
              }}
              className="inline-flex h-10 items-center rounded-pill bg-surface-2 px-4 text-sm font-medium text-text transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {changing ? 'Use default' : 'Change account'}
              <span className="sr-only"> for this month ({c.name})</span>
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

type AnalyticsView = 'all' | 'income' | 'spending'
const VIEWS: { value: AnalyticsView; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'spending', label: 'Spending' },
]

function AnalyticsCard() {
  const { state } = useOrby()
  const [view, setView] = useState<AnalyticsView>('all')
  const today = localToday()
  const todayMs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const curStart = periodStart(today, state.payday)
  const prevStart = periodStart(new Date(curStart - DAY_MS), state.payday)
  const elapsed = Math.round((todayMs - curStart) / DAY_MS)
  const prevLength = Math.round((curStart - prevStart) / DAY_MS)

  // Running total for each day of a period, from its first day. Transfers are never counted.
  const running = (from: number, count: number, type: 'expense' | 'income'): number[] => {
    const daily = Array<number>(count).fill(0)
    for (const t of state.txns) {
      if (t.type !== type) continue
      const i = Math.round((Date.parse(t.date) - from) / DAY_MS)
      if (i >= 0 && i < count) daily[i] += t.amount
    }
    let sum = 0
    return daily.map(v => (sum += v))
  }
  const spendCur = running(curStart, elapsed + 1, 'expense')
  const spendPrev = running(prevStart, prevLength, 'expense')
  const incomeCur = running(curStart, elapsed + 1, 'income')
  const incomePrev = running(prevStart, prevLength, 'income')
  const spent = spendCur[elapsed] ?? 0
  const income = incomeCur[elapsed] ?? 0

  const pts = (ys: number[]): LinePoint[] => ys.map((y, i) => ({ x: `Day ${i + 1}`, y }))
  const series: LineSeries[] =
    view === 'spending'
      ? [
          { label: 'This period', colorClass: 'text-accent', points: pts(spendCur) },
          { label: 'Last period', colorClass: 'text-muted', points: pts(spendPrev) },
        ]
      : view === 'income'
        ? [
            { label: 'This period', colorClass: 'text-success', points: pts(incomeCur) },
            { label: 'Last period', colorClass: 'text-muted', points: pts(incomePrev) },
          ]
        : [
            { label: 'Spending this period', colorClass: 'text-accent', points: pts(spendCur) },
            { label: 'Spending last period', colorClass: 'text-muted', points: pts(spendPrev) },
            { label: 'Income this period', colorClass: 'text-success', points: pts(incomeCur) },
          ]

  // Against the same number of days last period, so a part-way period is compared fairly.
  const compare = (label: string, cur: number, prev: number[]): { text: string; pct: number | null } => {
    const prevSame = prev[Math.min(elapsed, prev.length - 1)] ?? 0
    if (prevSame <= 0) return { text: `No ${label.toLowerCase()} last period to compare with yet.`, pct: null }
    const pct = Math.round(((cur - prevSame) / prevSame) * 100)
    return {
      text:
        pct === 0
          ? `${label} is level with the same days last period.`
          : `${label} is ${pct > 0 ? 'up' : 'down'} ${Math.abs(pct)}% on the same days last period.`,
      pct,
    }
  }
  const summary = view === 'income' ? compare('Income', income, incomePrev) : compare('Spending', spent, spendPrev)
  const TrendIcon = summary.pct === null || summary.pct === 0 ? Minus : summary.pct > 0 ? TrendingUp : TrendingDown
  const chartLabel =
    view === 'income'
      ? 'Income over the current and last period'
      : view === 'spending'
        ? 'Spending over the current and last period'
        : 'Spending and income over the current and last period'
  const headline =
    view === 'income'
      ? { label: 'Income this period', value: income }
      : view === 'spending'
        ? { label: 'Spent this period', value: spent }
        : { label: 'Net this period', value: income - spent }

  const curISO = iso(curStart)
  const todayISO = iso(todayMs)
  const chip = (active: boolean) =>
    `h-9 rounded-pill px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
      active ? 'bg-text text-bg' : 'bg-surface-2 text-text hover:bg-bg'
    }`

  return (
    <section id="analytics" aria-labelledby="analytics-heading" className="flex min-w-0 scroll-mt-6 flex-col gap-5 rounded-card bg-surface p-5">
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <h2 id="analytics-heading" className="text-lg font-semibold text-text">
          Analytics
        </h2>
        <p className="shrink-0 text-xs text-muted">
          {fmtDay(curISO)} – {fmtDay(todayISO)}
        </p>
      </div>
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {VIEWS.map(v => (
          <button key={v.value} type="button" aria-pressed={view === v.value} onClick={() => setView(v.value)} className={chip(view === v.value)}>
            {v.label}
          </button>
        ))}
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted">{headline.label}</p>
        <p className={`mt-1 text-3xl font-bold tracking-tight whitespace-nowrap tabular-nums ${headline.value < 0 ? 'text-danger' : 'text-text'}`}>
          {headline.value < 0 && '−'}
          <Amount paise={Math.abs(headline.value)} />
        </p>
      </div>
      <div className="pt-6">
        <LineChart series={series} ariaLabel={chartLabel} formatY={y => formatINR(y)} smooth marker />
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-3 rounded-2xl bg-surface-2 p-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success/15 text-success">
            <ArrowDownLeft aria-hidden="true" className="size-[1.125rem]" />
          </span>
          <div className="min-w-0">
            <dt className="text-xs text-muted">Total income</dt>
            <dd>
              <Amount paise={income} className="mt-0.5 block text-lg font-semibold whitespace-nowrap text-text" />
            </dd>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3 rounded-2xl bg-surface-2 p-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/20 text-accent">
            <ArrowUpRight aria-hidden="true" className="size-[1.125rem]" />
          </span>
          <div className="min-w-0">
            <dt className="text-xs text-muted">Total spent</dt>
            <dd>
              <Amount paise={spent} className="mt-0.5 block text-lg font-semibold whitespace-nowrap text-text" />
            </dd>
          </div>
        </div>
      </dl>
      <p className="flex items-center gap-3 rounded-2xl bg-pastel-2 p-3 text-sm font-medium text-on-pastel">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-black/10">
          <TrendIcon aria-hidden="true" className="size-[1.125rem]" />
        </span>
        {summary.text}
      </p>
    </section>
  )
}

function DebtsCard() {
  const { state } = useOrby()
  if (!state.modules.debts) return null
  const today = localToday()

  return (
    <Card id="debts" title="Debts">
      {state.debts.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No debts added.</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-border">
          {state.debts.flatMap(d =>
            withNextSlot(periodOccurrences(d.dueDay, today, state.payday)).map(o => (
              <DebtRow key={`${d.id}-${o?.month ?? 'next'}`} d={d} occurrence={o} today={today} />
            )),
          )}
        </ul>
      )}
    </Card>
  )
}

// Same pattern as a commitment: pay this period from the default account, or change it for this month.
function DebtRow({ d, occurrence, today }: { d: Debt; occurrence?: Occurrence; today: Date }) {
  const { state, payDebt } = useOrby()
  const [changing, setChanging] = useState(false)
  const [picked, setPicked] = useState('')
  const defaultAccount = state.accounts.find(a => a.id === d.accountId)
  const showPicker = changing || defaultAccount === undefined
  const payFrom = showPicker ? picked : (defaultAccount?.id ?? '')
  const chosen = state.accounts.find(a => a.id === payFrom)
  const paidFrom = occurrence ? d.paid?.[occurrence.month] : undefined
  const paidAccount = state.accounts.find(a => a.id === paidFrom)
  const nextDue = occurrence?.date ?? nextOccurrence(d.dueDay, nextPayday(today, state.payday).getTime())
  const daysLeft = occurrence ? Math.round((occurrence.date - Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) / DAY_MS) : 0
  // This occurrence's unpaid share of what is owed; 0 when nothing is owed for it.
  const share = occurrence ? (debtDues(d, today, state.payday).find(x => x.occurrence.month === occurrence.month)?.amount ?? 0) : 0
  // Nothing to pay: the debt is cleared, or this occurrence gets nothing. Such a row has no due text, Overdue or Mark paid.
  const settled = paidFrom === undefined && (d.owed === 0 || (occurrence !== undefined && share === 0))
  // A paid occurrence shows its monthly due; an unpaid one its share; a period without one, what the next due would take.
  const shown = occurrence ? (paidFrom !== undefined ? d.monthlyDue : share) : Math.min(d.monthlyDue, d.owed)

  return (
    <li className="flex min-w-0 flex-col gap-3 py-4">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text" title={d.name}>
            {d.name}
          </p>
          <p className="text-xs text-muted">
            {settled ? (
              DEBT_KIND[d.kind]
            ) : (
              <>
                {DEBT_KIND[d.kind]} · {occurrence ? 'Due' : 'Next due'} {dayFormat.format(new Date(nextDue))} · <Amount paise={shown} />
              </>
            )}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs text-muted">Owed</p>
          <Amount paise={d.owed} className="block font-semibold whitespace-nowrap text-danger" />
          {settled ? (
            <p className="text-xs font-medium text-muted">{d.owed === 0 ? 'Nothing owed' : 'Covered by an earlier due'}</p>
          ) : (
            occurrence &&
            paidFrom === undefined && <p className={`text-xs font-medium ${daysLeft < 0 ? 'text-danger' : 'text-muted'}`}>{dueText(daysLeft)}</p>
          )}
        </div>
      </div>

      {/* A period without an occurrence, or one with nothing to pay, has nothing to mark. */}
      {!occurrence || settled ? null : paidFrom !== undefined ? (
        <p className="flex items-center gap-1 text-xs font-medium text-success">
          <Check aria-hidden="true" className="size-3.5" />
          Paid from {paidAccount?.nickname ?? 'an account'} this month.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {showPicker && (
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted">
              Pay {d.name} from this month
              <select
                value={payFrom}
                onChange={e => setPicked(e.target.value)}
                className="w-full rounded-2xl bg-surface-2 px-3 py-2 text-sm text-text"
              >
                {defaultAccount === undefined && <option value="">Choose an account</option>}
                {state.accounts.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.nickname}
                    {a.last4 ? ` (•••• ${a.last4})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {chosen !== undefined && wouldOverdraw(chosen, state.txns, share) && (
            <p className="text-xs text-warning">{chosen.nickname} may not cover this payment.</p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={chosen === undefined}
              onClick={() => payDebt(d.id, payFrom, occurrence.month)}
              className="inline-flex h-10 items-center rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent transition-opacity active:opacity-80 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Mark paid
              <span className="sr-only"> for {d.name}</span>
            </button>
            {defaultAccount !== undefined && (
              <button
                type="button"
                aria-expanded={changing}
                onClick={() => {
                  setChanging(v => !v)
                  setPicked(defaultAccount.id)
                }}
                className="inline-flex h-10 items-center rounded-pill bg-surface-2 px-4 text-sm font-medium text-text transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {changing ? 'Use default' : 'Change account'}
                <span className="sr-only"> for this month ({d.name})</span>
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}

const LATEST = 4

// The latest few for the selected card, opening to the full paged history with See all.
function TransactionsCard({ selectedId }: { selectedId: string }) {
  const { state } = useOrby()
  const [shown, setShown] = useState(LATEST)
  const expanded = shown > LATEST
  const today = localToday()
  const todayISO = iso(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  const yesterdayISO = iso(Date.parse(todayISO) - DAY_MS)
  const selected = state.accounts.find(a => a.id === selectedId)
  const nickname = (id?: string) => state.accounts.find(a => a.id === id)?.nickname ?? 'Account'

  // Newest first; for the same day, the most recently added first.
  const all = state.txns
    .map((t, i) => ({ t, i }))
    .filter(({ t }) => t.accountId === selectedId || t.toAccountId === selectedId)
    .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i)
    .map(x => x.t)
  const visible = all.slice(0, shown)
  const groups: { date: string; items: Transaction[] }[] = []
  for (const t of visible) {
    const last = groups.at(-1)
    if (last && last.date === t.date) last.items.push(t)
    else groups.push({ date: t.date, items: [t] })
  }
  const dayLabel = (d: string) => (d === todayISO ? 'Today' : d === yesterdayISO ? 'Yesterday' : fmtDay(d))

  return (
    <section id="transactions" aria-labelledby="transactions-heading" className="flex min-w-0 scroll-mt-6 flex-col gap-4 rounded-card bg-surface p-5">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="transactions-heading" className="text-lg font-semibold text-text">
            {expanded ? 'Transactions' : 'Latest transactions'}
          </h2>
          <p className="truncate text-xs text-muted">{selected?.nickname ?? 'This account'} · swipe the cards to switch</p>
        </div>
        {all.length > LATEST && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="transactions-list"
            onClick={() => setShown(expanded ? LATEST : PAGE_SIZE)}
            className="inline-flex h-9 shrink-0 items-center rounded-pill bg-surface-2 px-4 text-sm font-medium text-text transition-colors hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {expanded ? 'Show less' : 'See all'}
          </button>
        )}
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-muted">No transactions for {selected?.nickname ?? 'this account'} yet.</p>
      ) : (
        <div id="transactions-list" className="flex flex-col gap-3">
          {groups.map(g => (
            <div key={g.date}>
              <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{dayLabel(g.date)}</h3>
              <ul className="mt-1 flex flex-col">
                {g.items.map(t => {
                  const isTransfer = t.type === 'transfer'
                  const Icon = isTransfer ? ArrowLeftRight : CATEGORY_ICON[t.category]
                  const incoming = t.type === 'income' || (t.type === 'transfer' && t.toAccountId === selectedId)
                  const sign = incoming ? '+' : '−'
                  const colour = t.type === 'income' ? 'text-success' : 'text-text'
                  const base = isTransfer ? 'Transfer' : CATEGORY_LABEL[t.category]
                  const label = t.note ?? base
                  const sub = isTransfer ? `${nickname(t.accountId)} to ${nickname(t.toAccountId)}` : `${base} · ${nickname(t.accountId)}`
                  return (
                    <li key={t.id} className="flex min-w-0 items-center gap-3 py-2.5">
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-text">
                        <Icon aria-hidden="true" className="size-[1.125rem]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-text" title={label}>
                          {label}
                        </p>
                        <p className="truncate text-xs text-muted" title={sub}>
                          {sub}
                        </p>
                      </div>
                      <span className={`shrink-0 font-semibold tabular-nums whitespace-nowrap ${colour}`}>
                        <span className="sr-only">
                          {isTransfer ? (incoming ? 'Moved in ' : 'Moved out ') : incoming ? 'Received ' : 'Paid '}
                        </span>
                        {sign}
                        <Amount paise={t.amount} />
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      {expanded && all.length > shown && (
        <button
          type="button"
          onClick={() => setShown(n => n + PAGE_SIZE)}
          className="self-center rounded-pill bg-surface-2 px-5 py-2.5 text-sm font-semibold text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Show more
        </button>
      )}
    </section>
  )
}
