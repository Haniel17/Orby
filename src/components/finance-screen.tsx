'use client'

import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  FileUp,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Check,
  Plus,
  ChevronDown,
  Coins,
  Minus,
  Fuel,
  House,
  Repeat,
  Search,
  ShoppingBag,
  Tag,
  Train,
  TrendingDown,
  TrendingUp,
  Utensils,
  Wine,
  X,
  type LucideIcon,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react'
import { AccountCarousel, Balance } from '@/components/account-carousel'
import { accountOptions, Select } from '@/components/select'
import { AddAccountSheet } from '@/components/add-account-sheet'
import { AddExpenseSheet, type EntryKind } from '@/components/add-expense-sheet'
import { LineChart, type LinePoint, type LineSeries } from '@/components/line-chart'
import { Reveal } from '@/components/reveal'
import { Amount } from '@/components/money'
import { FinanceHub } from '@/components/finance-tabs'
import { SubscriptionReminders } from '@/components/subscriptions'
import { ImportStatementSheet } from '@/components/import-statement'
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
  parseRupees,
  periodStart,
  wouldOverdraw,
  type Occurrence,
} from '@/lib/money'
import { useOrby } from '@/lib/store'
import { txnMatches } from '@/lib/transactions'
import type { Category, Debt, FixedCommitment, Transaction } from '@/lib/types'
import { useLinger } from '@/lib/use-linger'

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
  const [selectedId, setSelectedId] = useState(() => state.accounts[0]?.id ?? '')
  const [hidden, setHidden] = useState(true) // card balances start hidden each time Finance opens
  // Net worth and the three entries, the bank cards, anything billing soon, then one tile per section.
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Finance</h1>
        <p className="mt-1 text-sm text-muted">Your money, cards and everything due.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
        <NetWorthHeader />
        <MyCards selectedId={selectedId} onSelect={setSelectedId} hidden={hidden} setHidden={setHidden} />
      </div>
      <SubscriptionReminders />
      <FinanceHub />
    </div>
  )
}

// The sheet is driven by the URL: any Finance page with ?add=expense, ?add=income, ?add=transfer or ?add=import, and optionally
// &account=<id> to preselect the account. Closing keeps the page.
function QuickAddSheet() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const add = params.get('add')
  const kind: EntryKind | null = add === 'expense' || add === 'income' || add === 'transfer' ? add : null
  const close = () => router.replace(pathname, { scroll: false })
  return (
    <>
      <AddExpenseSheet kind={kind} accountId={params.get('account') ?? undefined} onClose={close} />
      <ImportStatementSheet open={add === 'import'} onClose={close} />
    </>
  )
}

// Reading the query needs a Suspense boundary; the Finance layout mounts this once for every Finance page.
export function FinanceQuickAdd() {
  return (
    <Suspense fallback={null}>
      <QuickAddSheet />
    </Suspense>
  )
}

export function Card({ id, title, children, className = '' }: { id?: string; title: string; children: ReactNode; className?: string }) {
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
  if (state.modules.debts)
    rows.push({
      label: 'Debts',
      value: (
        <>
          − <Amount paise={p.debts} />
        </>
      ),
      danger: true,
    })
  // Paise sit smaller and quieter than the rupees.
  const text = formatINR(nw.total)
  const dot = text.lastIndexOf('.')
  const whole = dot === -1 ? text : text.slice(0, dot)
  const fraction = dot === -1 ? '' : text.slice(dot)

  return (
    // Always dark, like Home's hero: the one figure the page is about, with its breakdown and the three entries inside.
    <section
      aria-labelledby="net-worth-heading"
      className="relative flex min-w-0 flex-col gap-5 overflow-hidden rounded-card bg-hero p-5 text-on-hero md:p-6"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_85%_10%,rgba(150,170,140,0.35),transparent_60%),radial-gradient(90%_70%_at_30%_120%,rgba(90,110,90,0.45),transparent_65%)]"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="net-worth-heading" className="text-sm font-medium opacity-80">
            Net worth
          </h2>
          <p className="mt-1.5 text-[clamp(2.25rem,11vw,3.25rem)] leading-none font-bold tracking-tight whitespace-nowrap tabular-nums">
            {whole}
            {fraction && <span className="text-[0.5em] font-semibold opacity-60">{fraction}</span>}
          </p>
          <p className="mt-3 text-xs opacity-70">
            USD rate {state.usdInr.rate.toFixed(2)} · {longDate.format(new Date(`${state.usdInr.date}T00:00:00Z`))}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="net-worth-breakdown"
          onClick={() => setOpen(v => !v)}
          className="grid size-11 shrink-0 place-items-center rounded-pill bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-hero"
        >
          <span className="sr-only">{open ? 'Hide breakdown' : 'Show breakdown'}</span>
          <ChevronDown aria-hidden="true" className={`size-5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <Reveal open={open} id="net-worth-breakdown">
        <div className="relative rounded-2xl bg-white/8 px-4 py-2">
          <ul className="flex flex-col divide-y divide-white/15">
            {rows.map(r => (
              <li key={r.label} className="flex min-w-0 items-center justify-between gap-4 py-2.5 text-sm">
                <span className="opacity-75">{r.label}</span>
                <span className={`text-right font-semibold tabular-nums ${r.danger ? 'text-[#f2a39a]' : ''}`}>{r.value}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 mb-2 text-xs opacity-70">
            Fixed deposits at principal. US stocks converted at the rate above. As of {longDate.format(today)}.
          </p>
        </div>
      </Reveal>
      <QuickActions />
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
    <nav aria-label="Quick actions" className="relative grid grid-cols-3 gap-2">
      {ACTIONS.map(({ href, label, sr, Icon }) => (
        <Link
          key={href}
          href={href}
          scroll={false}
          className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl bg-white/10 px-1 py-3 text-[0.8125rem] font-semibold transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-hero sm:text-sm"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-on-hero text-hero">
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

// hidden: balances show as dots. The page holds it (starting true each time it opens), so its own lists can hide too.
export function MyCards({
  selectedId,
  onSelect,
  hidden,
  setHidden,
}: {
  selectedId: string
  onSelect: (id: string) => void
  hidden: boolean
  setHidden: (update: (hidden: boolean) => boolean) => void
}) {
  const { state } = useOrby()
  const accounts = state.accounts.map(a => ({ ...a, balance: accountBalance(a, state.txns) }))
  const total = accounts.reduce((sum, a) => sum + a.balance, 0)
  const selected = accounts.find(a => a.id === selectedId) ?? accounts[0]
  const [opened, setOpened] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  return (
    <section id="accounts" aria-labelledby="accounts-heading" className="min-w-0 scroll-mt-6">
      <div className="mb-3 flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="accounts-heading" className="text-lg font-semibold text-text">
            My cards
          </h2>
          <p className="truncate text-sm text-muted">
            Total <Balance paise={total} hidden={hidden} className="font-semibold text-text" />
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text transition-colors hover:bg-surface ${cardFocus}`}
        >
          <Plus aria-hidden="true" className="size-4" />
          Add card
        </button>
      </div>
      {selected ? (
        <>
          <AccountCarousel
            accounts={accounts}
            selectedId={selected.id}
            onSelect={onSelect}
            onOpen={setOpened}
            hidden={hidden}
            onToggleHidden={() => setHidden(h => !h)}
          />
          <p className="mt-1 text-center text-xs text-muted">Tap a card to add money spent or received</p>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={`flex min-h-40 w-full flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-border p-5 text-sm text-muted transition-colors hover:border-text hover:text-text ${cardFocus}`}
        >
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-2xl bg-pastel-3 text-on-pastel">
            <Plus className="size-5" />
          </span>
          <span>
            <span className="block font-semibold text-text">Add your first card</span>
            Bank accounts and cards show here, last 4 digits only.
          </span>
        </button>
      )}
      <CardActionSheet account={accounts.find(a => a.id === opened) ?? null} hidden={hidden} onClose={() => setOpened(null)} />
      <AddAccountSheet open={adding} onClose={() => setAdding(false)} />
    </section>
  )
}

const CARD_ACTIONS: { kind: EntryKind; label: string; sub: string; Icon: LucideIcon; dark?: boolean }[] = [
  { kind: 'expense', label: 'I spent from it', sub: 'Petrol, food, shopping…', Icon: ArrowUpRight, dark: true },
  { kind: 'income', label: 'I received money', sub: 'Salary or extra income', Icon: ArrowDownLeft },
  { kind: 'transfer', label: 'Move money', sub: 'To another of your accounts', Icon: ArrowLeftRight },
]
const cardFocus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

// Opened by tapping a card: what happened on this card? Each choice opens the add sheet with the card already picked.
function CardActionSheet({
  account,
  hidden,
  onClose,
}: {
  account: { id: string; nickname: string; last4?: string; balance: number; minBalance?: number } | null
  hidden: boolean
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const pathname = usePathname()
  const shown = useLinger(account)
  const { removeAccount } = useOrby()
  const [confirming, setConfirming] = useState(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (account && !d.open) d.showModal()
    if (!account && d.open) d.close()
  }, [account])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    const done = () => {
      setConfirming(false)
      onCloseRef.current()
    }
    d.addEventListener('close', done)
    return () => d.removeEventListener('close', done)
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="card-actions-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="sheet m-0 w-full max-w-none rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-md md:rounded-card"
    >
      {shown && (
        <div className="flex flex-col gap-4 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="card-actions-title" className="truncate text-xl font-semibold">
                {shown.nickname}
                {shown.last4 ? <span className="ml-2 text-sm font-medium tracking-widest text-muted">•••• {shown.last4}</span> : null}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                Balance <Balance paise={shown.balance} hidden={hidden} className="font-semibold text-text" />
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className={`grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 ${cardFocus}`}
            >
              <X aria-hidden="true" className="size-5" />
              <span className="sr-only">Close</span>
            </button>
          </div>
          <p className="text-sm font-medium">What happened on this card?</p>
          <ul className="flex flex-col gap-2">
            {CARD_ACTIONS.map(({ kind, label, sub, Icon, dark }) => (
              <li key={kind}>
                <Link
                  href={`${pathname}?add=${kind}&account=${encodeURIComponent(shown.id)}`}
                  scroll={false}
                  onClick={onClose}
                  className={`flex items-center gap-4 rounded-2xl p-4 transition-colors ${cardFocus} ${
                    dark ? 'bg-text text-bg' : 'bg-surface-2 text-text hover:bg-bg'
                  }`}
                >
                  <span
                    className={`grid size-11 shrink-0 place-items-center rounded-full ${dark ? 'bg-bg text-text' : 'bg-surface text-text'}`}
                  >
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{label}</span>
                    <span className={`block text-sm ${dark ? 'text-bg/70' : 'text-muted'}`}>{sub}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <MinBalance key={shown.id} id={shown.id} amount={shown.minBalance ?? 0} />
          {confirming ? (
            <div role="group" aria-labelledby="remove-card-title" className="sheet-confirm rounded-2xl bg-danger/10 p-4">
              <p id="remove-card-title" className="font-semibold">
                Remove {shown.nickname}?
              </p>
              <p className="mt-1 text-sm text-muted">It leaves your cards and net worth. Entries you already added stay in your history.</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={() => setConfirming(false)}
                  className={`min-h-11 flex-1 rounded-pill bg-surface text-sm font-semibold ${cardFocus}`}
                >
                  Keep card
                </button>
                <button
                  type="button"
                  onClick={() => {
                    removeAccount(shown.id)
                    onClose()
                  }}
                  className={`min-h-11 flex-1 rounded-pill bg-danger text-sm font-semibold text-bg active:scale-[0.98] ${cardFocus}`}
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className={`mx-auto flex min-h-11 items-center gap-2 rounded-pill px-4 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 ${cardFocus}`}
            >
              <Trash2 aria-hidden="true" className="size-4" />
              Remove card
            </button>
          )}
        </div>
      )}
    </dialog>
  )
}

// The amount the user always keeps on a card. Safe to spend on Home leaves it out.
function MinBalance({ id, amount }: { id: string; amount: number }) {
  const { setMinBalance } = useOrby()
  const [text, setText] = useState<string | null>(null) // null while not editing
  const [error, setError] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = text?.trim() ? parseRupees(text, true) : { ok: true as const, paise: 0 }
    if (!p.ok) return setError(p.error)
    setMinBalance(id, p.paise)
    setText(null)
  }
  if (text === null)
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 p-4">
        <div className="min-w-0">
          <p className="font-semibold">Minimum balance</p>
          <p className="text-sm text-muted">
            {amount > 0 ? `${formatINR(amount)} kept out of Safe to spend` : 'Keep some out of Safe to spend'}
          </p>
        </div>
        <button
          type="button"
          aria-label={amount > 0 ? 'Change minimum balance' : 'Set minimum balance'}
          onClick={() => {
            setError('')
            setText(amount > 0 ? String(amount / 100) : '')
          }}
          className={`min-h-11 shrink-0 rounded-pill bg-surface px-4 text-sm font-semibold ${cardFocus}`}
        >
          {amount > 0 ? 'Change' : 'Set'}
        </button>
      </div>
    )
  return (
    <form onSubmit={submit} noValidate className="sheet-confirm flex flex-col gap-2 rounded-2xl bg-surface-2 p-4">
      <label htmlFor="min-balance" className="font-semibold">
        Minimum balance
      </label>
      <div className="flex gap-2">
        <input
          id="min-balance"
          autoFocus
          value={text}
          onChange={e => setText(e.target.value)}
          inputMode="decimal"
          placeholder="₹1,000"
          aria-invalid={error !== ''}
          aria-describedby={error ? 'min-balance-error' : 'min-balance-hint'}
          className={`w-full min-w-0 rounded-2xl bg-surface px-4 py-2.5 text-base text-text placeholder:text-muted ${cardFocus}`}
        />
        <button type="submit" className={`min-h-11 shrink-0 rounded-pill bg-text px-4 text-sm font-semibold text-bg ${cardFocus}`}>
          Save
        </button>
        <button
          type="button"
          onClick={() => setText(null)}
          aria-label="Cancel"
          className={`grid size-11 shrink-0 place-items-center rounded-full bg-surface ${cardFocus}`}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      {error ? (
        <p id="min-balance-error" role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : (
        <p id="min-balance-hint" className="text-sm text-muted">
          Leave it empty for no minimum.
        </p>
      )}
    </form>
  )
}

// A due with no occurrence in the period still gets one row, showing its next due date with nothing to mark.
const withNextSlot = (occurrences: Occurrence[]): (Occurrence | undefined)[] => (occurrences.length > 0 ? occurrences : [undefined])

// The fixed payments of the given groups for this pay period, each confirmed with one tap.
// A wide screen sets what is due side by side, as many as fit.
const SIDE_BY_SIDE = 'lg:grid lg:grid-cols-[repeat(auto-fit,minmax(22rem,1fr))] lg:gap-x-12'

export function CommitmentsCard({ id, title, groups }: { id: string; title: string; groups: FixedCommitment['group'][] }) {
  const { state } = useOrby()
  const today = localToday()
  const shown = GROUPS.filter(g => groups.includes(g.group))
  const none = !state.commitments.some(c => groups.includes(c.group))
  return (
    <Card id={id} title={title}>
      {none && <p className="mt-3 text-sm text-muted">Nothing here yet.</p>}
      <div className={`mt-4 flex flex-col gap-5 empty:hidden ${shown.length > 1 ? SIDE_BY_SIDE : ''}`}>
        {shown.map(({ group, label }) => {
          const items = state.commitments.filter(c => c.group === group)
          if (items.length === 0) return null
          return (
            <div key={group}>
              {shown.length > 1 && <h3 className="text-sm font-semibold text-muted">{label}</h3>}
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
          <p translate="no" className="truncate text-sm font-semibold text-text" title={c.name}>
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
          <Reveal open={changing}>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted">
              Pay {c.name} from this month
              <Select
                value={payFrom}
                options={accountOptions(state.accounts)}
                onChange={setPicked}
                placeholder="Choose an account"
                className="w-full rounded-2xl bg-surface-2 px-3 py-2 text-sm font-normal text-text"
              />
            </label>
          </Reveal>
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

export function AnalyticsCard() {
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
    <section
      id="analytics"
      aria-labelledby="analytics-heading"
      className="flex min-w-0 scroll-mt-6 flex-col gap-5 rounded-card bg-surface p-5"
    >
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <h2 id="analytics-heading" className="text-lg font-semibold text-text">
          This pay period
        </h2>
        <p className="shrink-0 text-xs text-muted">
          {fmtDay(curISO)} – {fmtDay(todayISO)}
        </p>
      </div>
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {VIEWS.map(v => (
          <button
            key={v.value}
            type="button"
            aria-pressed={view === v.value}
            onClick={() => setView(v.value)}
            className={chip(view === v.value)}
          >
            {v.label}
          </button>
        ))}
      </div>
      <div className="min-w-0">
        <p className="text-sm text-muted">{headline.label}</p>
        <p
          className={`mt-1 text-3xl font-bold tracking-tight whitespace-nowrap tabular-nums ${headline.value < 0 ? 'text-danger' : 'text-text'}`}
        >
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

export function DebtsCard() {
  const { state } = useOrby()
  if (!state.modules.debts) return null
  const today = localToday()

  return (
    <Card id="debts" title="Debts">
      {state.debts.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No debts added.</p>
      ) : (
        <ul className={`mt-3 flex flex-col divide-y divide-border lg:divide-y-0 ${SIDE_BY_SIDE}`}>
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
  const daysLeft = occurrence
    ? Math.round((occurrence.date - Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())) / DAY_MS)
    : 0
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
          <p translate="no" className="truncate text-sm font-semibold text-text" title={d.name}>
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
            paidFrom === undefined && (
              <p className={`text-xs font-medium ${daysLeft < 0 ? 'text-danger' : 'text-muted'}`}>{dueText(daysLeft)}</p>
            )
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
              <Select
                value={payFrom}
                options={accountOptions(state.accounts)}
                onChange={setPicked}
                placeholder="Choose an account"
                className="w-full rounded-2xl bg-surface-2 px-3 py-2 text-sm font-normal text-text"
              />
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

type TxnFilter = 'all' | 'expense' | 'income' | 'transfer'
const TXN_FILTERS: { value: TxnFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'expense', label: 'Spent' },
  { value: 'income', label: 'Received' },
  { value: 'transfer', label: 'Transfers' },
]

// Newest first; for the same day, the most recently added first.
function newestFirst(txns: Transaction[]): Transaction[] {
  return txns
    .map((t, i) => ({ t, i }))
    .sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i)
    .map(x => x.t)
}

// Transactions grouped under day headings. `viewpoint` is the account the list is seen from: a transfer into it
// reads as money in. With no viewpoint (every account at once) a transfer is shown without a sign.
function TxnGroups({ txns, viewpoint, reversible = false }: { txns: Transaction[]; viewpoint?: string; reversible?: boolean }) {
  const { state, setReversed, removeTxn } = useOrby()
  const today = localToday()
  const todayISO = iso(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  const yesterdayISO = iso(Date.parse(todayISO) - DAY_MS)
  const nickname = (id?: string) => state.accounts.find(a => a.id === id)?.nickname ?? 'Removed card'
  const dayLabel = (d: string) => (d === todayISO ? 'Today' : d === yesterdayISO ? 'Yesterday' : fmtDay(d))
  const groups: { date: string; items: Transaction[] }[] = []
  for (const t of txns) {
    const last = groups.at(-1)
    if (last && last.date === t.date) last.items.push(t)
    else groups.push({ date: t.date, items: [t] })
  }

  return (
    <div className="flex flex-col gap-3">
      {groups.map(g => (
        <div key={g.date}>
          <h3 className="text-xs font-semibold text-muted">{dayLabel(g.date)}</h3>
          <ul className="mt-1 flex flex-col">
            {g.items.map(t => {
              const isTransfer = t.type === 'transfer'
              const Icon = isTransfer ? ArrowLeftRight : CATEGORY_ICON[t.category]
              const incoming = t.type === 'income' || (isTransfer && viewpoint !== undefined && t.toAccountId === viewpoint)
              const sign = isTransfer && viewpoint === undefined ? '' : incoming ? '+' : '−'
              const colour = t.type === 'income' ? 'text-success' : 'text-text'
              const base = isTransfer ? 'Transfer' : CATEGORY_LABEL[t.category]
              const label = t.note ?? base
              const where = isTransfer ? `${nickname(t.accountId)} to ${nickname(t.toAccountId)}` : `${base} · ${nickname(t.accountId)}`
              const sub = t.reversed ? `Reversed · ${where}` : t.past ? `Past, not in balance · ${where}` : where
              const spoken = isTransfer
                ? viewpoint === undefined
                  ? 'Moved '
                  : incoming
                    ? 'Moved in '
                    : 'Moved out '
                : incoming
                  ? 'Received '
                  : 'Paid '
              return (
                <li key={t.id} className="flex min-w-0 items-center gap-2 py-2.5 sm:gap-3">
                  <span className="grid size-9 shrink-0 sm:size-11 place-items-center rounded-full bg-surface-2 text-text">
                    <Icon aria-hidden="true" className="size-[1.125rem]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-semibold ${t.reversed ? 'text-muted line-through' : 'text-text'}`} title={label}>
                      {label}
                    </p>
                    <p className="truncate text-xs text-muted" title={sub}>
                      {sub}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-semibold tabular-nums whitespace-nowrap max-sm:text-sm ${t.reversed ? 'text-muted line-through' : colour}`}
                  >
                    <span className="sr-only">{t.reversed ? 'Reversed: ' : spoken}</span>
                    {sign}
                    <Amount paise={t.amount} />
                  </span>
                  {reversible && (
                    <button
                      type="button"
                      onClick={() => {
                        if (t.reversed || window.confirm(`Reverse ${label}? It stays in the list but stops counting anywhere.`))
                          setReversed(t.id, !t.reversed)
                      }}
                      aria-label={`${t.reversed ? 'Undo' : 'Reverse'} ${label}`}
                      title={t.reversed ? 'Undo' : 'Reverse'}
                      className={`${pillButton} h-8 shrink-0 justify-center bg-surface-2 text-xs text-text hover:bg-bg max-sm:w-8 max-sm:px-0 sm:px-3`}
                    >
                      <span className="max-sm:hidden">{t.reversed ? 'Undo' : 'Reverse'}</span>
                      {t.reversed ? (
                        <Redo2 aria-hidden="true" className="size-4 sm:hidden" />
                      ) : (
                        <Undo2 aria-hidden="true" className="size-4 sm:hidden" />
                      )}
                    </button>
                  )}
                  {reversible && (
                    <button
                      type="button"
                      aria-label={`Delete ${label}`}
                      title="Delete"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Delete ${label} (${sign}₹${(t.amount / 100).toLocaleString('en-IN')})? It is removed for good and can't be undone.`,
                          )
                        )
                          removeTxn(t.id)
                      }}
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-muted transition-colors hover:bg-bg hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

const pillButton =
  'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-pill px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

// Every transaction, narrowed by account, by kind and by a search over the note, category, card and amount.
export function TransactionsScreen() {
  const { state, allTxns } = useOrby()
  const [accountId, setAccountId] = useState('all')
  const [kind, setKind] = useState<TxnFilter>('all')
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE_SIZE)
  const q = query.trim().toLowerCase()
  const matches = newestFirst(
    allTxns.filter(
      t =>
        (accountId === 'all' || t.accountId === accountId || t.toAccountId === accountId) &&
        (kind === 'all' || t.type === kind) &&
        txnMatches(t, q, state.accounts),
    ),
  )
  const spent = matches.filter(t => t.type === 'expense' && !t.reversed).reduce((s, t) => s + t.amount, 0)
  const received = matches.filter(t => t.type === 'income' && !t.reversed).reduce((s, t) => s + t.amount, 0)
  // Any change of filter starts again from the first page.
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v)
      setShown(PAGE_SIZE)
    }
  const chip = (active: boolean) => `${pillButton} font-medium ${active ? 'bg-text text-bg' : 'bg-surface text-text hover:bg-surface-2'}`

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Transactions</h1>
          <p className="mt-1 text-sm text-muted">
            {matches.length} {matches.length === 1 ? 'transaction' : 'transactions'} · spent{' '}
            <Amount paise={spent} className="font-semibold text-text" /> · received{' '}
            <Amount paise={received} className="font-semibold text-success" />
          </p>
        </div>
        <div className="flex gap-2 [&>*]:whitespace-nowrap max-sm:w-full max-sm:flex-wrap max-sm:[&>*]:flex-auto max-sm:[&>*]:justify-center max-sm:[&>*]:px-3 max-sm:[&>*]:text-[0.8125rem] max-[389px]:[&_svg]:hidden">
          <Link href="/finance/transactions?add=expense" scroll={false} className={`${pillButton} bg-text text-bg`}>
            <ArrowUpRight aria-hidden="true" className="size-4" />
            Add expense
          </Link>
          <Link href="/finance/transactions?add=income" scroll={false} className={`${pillButton} bg-surface text-text hover:bg-surface-2`}>
            <ArrowDownLeft aria-hidden="true" className="size-4" />
            Add income
          </Link>
          <Link href="/finance/transactions?add=import" scroll={false} className={`${pillButton} bg-surface text-text hover:bg-surface-2`}>
            <FileUp aria-hidden="true" className="size-4" />
            Import
          </Link>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <label className="relative block min-w-0 lg:w-80">
          <span className="sr-only">Search transactions</span>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={e => reset(setQuery)(e.target.value)}
            placeholder="Search notes, amounts, cards…"
            className="h-11 w-full rounded-pill bg-surface pr-4 pl-10 text-sm text-text placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          />
        </label>
        <div
          role="group"
          aria-label="Kind"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {TXN_FILTERS.map(f => (
            <button
              key={f.value}
              type="button"
              aria-pressed={kind === f.value}
              onClick={() => reset(setKind)(f.value)}
              className={chip(kind === f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div
        role="group"
        aria-label="Account"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {[{ id: 'all', nickname: 'All accounts' }, ...state.accounts].map(a => (
          <button
            translate="no"
            key={a.id}
            type="button"
            aria-pressed={accountId === a.id}
            onClick={() => reset(setAccountId)(a.id)}
            className={chip(accountId === a.id)}
          >
            {a.nickname}
          </button>
        ))}
      </div>

      <section aria-label="Transaction list" className="min-w-0 rounded-card bg-surface p-4 sm:p-5 md:p-6">
        {matches.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No transactions match.</p>
        ) : (
          <TxnGroups txns={matches.slice(0, shown)} viewpoint={accountId === 'all' ? undefined : accountId} reversible />
        )}
        {matches.length > shown && (
          <button
            type="button"
            onClick={() => setShown(n => n + PAGE_SIZE)}
            className={`${pillButton} mx-auto mt-4 flex bg-surface-2 text-text hover:bg-bg`}
          >
            Show more
          </button>
        )}
      </section>
    </div>
  )
}
