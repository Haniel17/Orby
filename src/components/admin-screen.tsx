'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CalendarDays,
  CalendarPlus,
  Clock,
  CreditCard,
  Database,
  HandCoins,
  KeyRound,
  Landmark,
  Laptop,
  LayoutGrid,
  LineChart,
  ListChecks,
  Lock,
  MailWarning,
  MonitorSmartphone,
  Palette,
  PiggyBank,
  Puzzle,
  ReceiptText,
  Save,
  ScanFace,
  Search,
  Smartphone,
  Sparkle,
  Tablet,
  Target,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { initials } from '@/components/avatar'
import type { Activity as Seen, AdminUser } from '@/lib/admin'

type View =
  | { phase: 'loading' }
  | { phase: 'hidden' }
  | { phase: 'error'; message: string }
  | { phase: 'locked'; hasPasskey: boolean }
  | { phase: 'open'; users: AdminUser[]; me: string }

const DAY = 86_400_000
const STROKE = 1.5
const ring = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--a-strong)'

async function call(body?: object) {
  const res = await fetch('/api/admin', {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

const fmtDate = (s: string) => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

function ago(s: string | null, now: number) {
  if (!s) return 'Never'
  const d = now - Date.parse(s)
  if (d < 60_000) return 'Just now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} min ago`
  if (d < DAY) return `${Math.floor(d / 3_600_000)} h ago`
  const days = Math.floor(d / DAY)
  return days === 1 ? 'Yesterday' : days < 30 ? `${days} days ago` : fmtDate(s)
}

// The owner's view of everyone who has signed up (api/admin/route.ts), behind Face ID / Touch ID.
export function AdminScreen() {
  const [view, setView] = useState<View>({ phase: 'loading' })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const load = useCallback(async () => {
    const { status, data } = await call().catch(() => ({ status: 0, data: {} as Record<string, never> }))
    if (status === 404) setView({ phase: 'hidden' })
    else if (status !== 200) setView({ phase: 'error', message: 'Couldn’t reach the server. Check your connection and try again.' })
    else if (data.unlocked) setView({ phase: 'open', users: data.users, me: data.me })
    else setView({ phase: 'locked', hasPasskey: data.hasPasskey })
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of server data
    void load()
  }, [load])

  // The unlock lasts 10 minutes on the server; the page locks itself at the same moment.
  useEffect(() => {
    if (view.phase !== 'open') return
    const t = setTimeout(() => void load(), 10 * 60_000 + 1000)
    return () => clearTimeout(t)
  }, [view.phase, load])

  async function biometric(kind: 'register' | 'unlock') {
    setBusy(true)
    setProblem('')
    try {
      const options = await call({ action: `${kind}-options` })
      if (options.status !== 200) throw new Error(options.data.error ?? 'Try again.')
      const response =
        kind === 'register'
          ? await startRegistration({ optionsJSON: options.data })
          : await startAuthentication({ optionsJSON: options.data })
      const done = await call({ action: kind, response })
      if (done.status !== 200) throw new Error(done.data.error ?? 'Try again.')
      await load()
    } catch (e) {
      const name = (e as Error).name
      setProblem(
        name === 'NotAllowedError' || name === 'AbortError'
          ? 'Cancelled. Try again when you’re ready.'
          : name === 'NotSupportedError'
            ? 'This device can’t do Face ID or Touch ID in the browser.'
            : (e as Error).message || 'Try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function lock() {
    await call({ action: 'lock' }).catch(() => null)
    await load()
  }

  return (
    <div className="admin">
      {view.phase === 'loading' && <div className="admin-panel h-72 animate-pulse" aria-busy="true" aria-label="Loading admin" />}
      {view.phase === 'hidden' && (
        <Panel>
          <Header />
          <p className="px-8 py-10 text-(--a-muted)">This page isn’t available for your account.</p>
        </Panel>
      )}
      {view.phase === 'error' && (
        <Panel>
          <Header />
          <div className="flex flex-col items-start gap-4 px-8 py-10">
            <p className="text-(--a-muted)">{view.message}</p>
            <StrongButton onClick={() => void load()}>Try again</StrongButton>
          </div>
        </Panel>
      )}
      {view.phase === 'locked' && <LockScreen hasPasskey={view.hasPasskey} busy={busy} problem={problem} onGo={biometric} />}
      {view.phase === 'open' && <People users={view.users} me={view.me} onLock={() => void lock()} />}
    </div>
  )
}

function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`admin-panel overflow-hidden ${className}`}>{children}</section>
}

function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="flex items-center gap-3 border-b border-(--a-line) px-6 py-5 sm:px-8 sm:py-6">
      <Sparkle aria-hidden="true" className="size-7 fill-current" strokeWidth={STROKE} />
      <h1 className="flex-1 text-2xl font-bold tracking-tight">Admin</h1>
      {children}
    </header>
  )
}

function StrongButton({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-12 items-center gap-2.5 rounded-full bg-(--a-strong) px-6 font-semibold text-(--a-on-strong) transition-transform active:scale-[0.98] disabled:opacity-60 ${ring}`}
    >
      {children}
    </button>
  )
}

function LockScreen({
  hasPasskey,
  busy,
  problem,
  onGo,
}: {
  hasPasskey: boolean
  busy: boolean
  problem: string
  onGo: (kind: 'register' | 'unlock') => void
}) {
  const Key = hasPasskey ? ScanFace : KeyRound
  return (
    <Panel className="mx-auto max-w-xl">
      <Header />
      <div className="flex flex-col items-center gap-5 px-8 pt-12 pb-14 text-center">
        <span className="grid size-20 place-items-center rounded-full bg-(--a-soft) shadow-[0_10px_30px_-18px_rgb(0_0_0/0.5)]">
          <ScanFace aria-hidden="true" className="size-9" strokeWidth={STROKE} />
        </span>
        <div>
          <h2 className="text-xl font-semibold">{hasPasskey ? 'Confirm it’s you' : 'Set up Face ID or Touch ID'}</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-(--a-muted)">
            {hasPasskey
              ? 'The people who use Orby are only shown after your device checks your face or fingerprint.'
              : 'Once, on this device: your face or fingerprint becomes the key to this page. It never leaves your device.'}
          </p>
        </div>
        <StrongButton disabled={busy} onClick={() => onGo(hasPasskey ? 'unlock' : 'register')}>
          <Key aria-hidden="true" className="size-5" strokeWidth={STROKE} />
          {busy ? 'Waiting for your device…' : hasPasskey ? 'Unlock' : 'Set up'}
        </StrongButton>
        <p role="status" className="min-h-5 text-sm text-(--a-muted)">
          {problem}
        </p>
      </div>
    </Panel>
  )
}

const FILTERS: ('All' | Seen)[] = ['All', 'Active', 'Quiet', 'Inactive']

function People({ users, me, onLock }: { users: AdminUser[]; me: string; onLock: () => void }) {
  const [now] = useState(() => Date.now())
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const [picked, setPicked] = useState<string | null>(users[0]?.id ?? null)
  const [showing, setShowing] = useState(false) // phones: the profile in place of the list

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return users.filter(
      u => (filter === 'All' || u.activity === filter) && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)),
    )
  }, [users, query, filter])
  const person = users.find(u => u.id === picked) ?? null
  const isNew = (u: AdminUser) => now - Date.parse(u.joined) <= 7 * DAY

  const stats: [string, number, LucideIcon][] = [
    ['People', users.length, Users],
    ['New this week', users.filter(isNew).length, UserPlus],
    ['Active this week', users.filter(u => u.activity === 'Active').length, Activity],
    ['Set up Orby', users.filter(u => u.setUp).length, LayoutGrid],
  ]

  return (
    <Panel>
      <Header>
        <button
          type="button"
          onClick={onLock}
          className={`inline-flex h-10 items-center gap-2 rounded-full bg-(--a-soft) px-4 text-sm font-semibold transition-colors hover:bg-(--a-line) ${ring}`}
        >
          <Lock aria-hidden="true" className="size-4" strokeWidth={STROKE} />
          Lock
        </button>
      </Header>

      <dl className="grid grid-cols-2 border-b border-(--a-line) lg:grid-cols-4">
        {stats.map(([label, value, Icon], i) => (
          <div
            key={label}
            className={`flex items-center gap-3 px-6 py-5 sm:px-8 ${i % 2 ? 'border-l border-(--a-line)' : ''} ${
              i > 1 ? 'border-t border-(--a-line) lg:border-t-0' : ''
            } ${i === 2 ? 'lg:border-l' : ''}`}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0 text-(--a-muted)" strokeWidth={STROKE} />
            <div className="min-w-0">
              <dt className="text-xs leading-tight text-(--a-muted)">{label}</dt>
              <dd className="text-2xl font-bold tracking-tight tabular-nums">{value}</dd>
            </div>
          </div>
        ))}
      </dl>

      <div className="grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className={`min-w-0 border-(--a-line) lg:border-r ${showing ? 'hidden lg:block' : ''}`}>
          <div className="flex flex-col gap-3 px-4 pt-5 sm:px-6">
            <label className="relative block">
              <span className="sr-only">Search people</span>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-(--a-muted)"
                strokeWidth={STROKE}
              />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search name or email"
                className={`h-11 w-full rounded-full bg-(--a-soft) pr-4 pl-10 text-sm placeholder:text-(--a-muted) ${ring}`}
              />
            </label>
            <div role="group" aria-label="Show" className="flex gap-1.5 overflow-x-auto">
              {FILTERS.map(f => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors ${ring} ${
                    filter === f ? 'bg-(--a-strong) text-(--a-on-strong)' : 'hover:bg-(--a-soft)'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <h2 className="px-6 pt-5 pb-2 text-sm text-(--a-muted) sm:px-8">
            People ({shown.length}
            {shown.length !== users.length ? ` of ${users.length}` : ''})
          </h2>
          <ul className="flex flex-col gap-1 px-3 pb-5 sm:px-4 lg:max-h-[42rem] lg:overflow-y-auto">
            {shown.map(u => {
              const on = u.id === picked
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    aria-current={on ? 'true' : undefined}
                    onClick={() => {
                      setPicked(u.id)
                      setShowing(true)
                    }}
                    className={`flex w-full items-center gap-3 rounded-full py-2.5 pr-4 pl-2.5 text-left transition-colors ${ring} ${
                      on ? 'bg-(--a-strong) text-(--a-on-strong)' : 'hover:bg-(--a-soft)'
                    }`}
                  >
                    <span className="relative grid size-10 shrink-0 place-items-center rounded-full border border-current/25 text-xs font-semibold">
                      {initials(u.name)}
                      {isNew(u) && (
                        <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-(--a-dot) ring-2 ring-(--a-from)">
                          <span className="sr-only">New this week</span>
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {u.name}
                        {u.id === me && <span className="ml-1.5 text-xs opacity-70">(you)</span>}
                      </span>
                      <span className={`block truncate text-xs ${on ? 'opacity-70' : 'text-(--a-muted)'}`}>{u.email}</span>
                    </span>
                    <span className={`shrink-0 text-xs ${on ? 'opacity-70' : 'text-(--a-muted)'}`}>{ago(u.lastSeen, now)}</span>
                  </button>
                </li>
              )
            })}
            {shown.length === 0 && <li className="px-4 py-6 text-sm text-(--a-muted)">No one matches.</li>}
          </ul>
        </div>

        <div className={`min-w-0 ${showing ? '' : 'hidden lg:block'}`}>
          {person ? (
            <Profile user={person} me={me} now={now} onBack={() => setShowing(false)} />
          ) : (
            <p className="px-8 py-10 text-(--a-muted)">No one has signed up yet.</p>
          )}
        </div>
      </div>
    </Panel>
  )
}

const DOT: Record<Seen, string> = { Active: 'bg-emerald-500', Quiet: 'bg-amber-400', Inactive: 'bg-zinc-400' }

const MODULE_ICON: Record<string, LucideIcon> = {
  Debts: HandCoins,
  Investments: LineChart,
  'Work schedule': Briefcase,
  Tasks: ListChecks,
  Planner: CalendarDays,
  'Savings goals': PiggyBank,
}

const deviceIcon = (d: string) => (/iPhone|Android/.test(d) ? Smartphone : /iPad/.test(d) ? Tablet : Laptop)

function Profile({ user: u, me, now, onBack }: { user: AdminUser; me: string; now: number; onBack: () => void }) {
  const made: [string, number, LucideIcon][] = [
    ['Accounts', u.counts.accounts, Wallet],
    ['Transactions', u.counts.transactions, ReceiptText],
    ['Bills', u.counts.bills, CreditCard],
    ['Debts', u.counts.debts, HandCoins],
    ['Investments', u.counts.investments, LineChart],
    ['Deposits', u.counts.deposits, Landmark],
    ['Goals', u.counts.goals, Target],
    ['Tasks', u.counts.tasks, ListChecks],
    ['Planner', u.counts.planner, CalendarDays],
  ]

  return (
    <article key={u.id} aria-labelledby="admin-person" className="animate-[fade-in_220ms_ease-out] px-4 pt-5 pb-8 sm:px-8">
      <button
        type="button"
        onClick={onBack}
        className={`mb-4 inline-flex h-10 items-center gap-2 rounded-full bg-(--a-soft) px-4 text-sm font-medium lg:hidden ${ring}`}
      >
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={STROKE} />
        People
      </button>

      <div className="flex items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-(--a-strong) text-xl font-semibold text-(--a-on-strong)">
          {initials(u.name)}
        </span>
        <div className="min-w-0">
          <h2 id="admin-person" className="truncate text-2xl font-bold tracking-tight">
            {u.name}
          </h2>
          <p className="truncate text-sm text-(--a-muted)">{u.email}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Chip>
          <span aria-hidden="true" className={`size-2 rounded-full ${DOT[u.activity]}`} />
          {u.activity}
        </Chip>
        <Chip>
          {u.verified ? (
            <BadgeCheck aria-hidden="true" className="size-4" strokeWidth={STROKE} />
          ) : (
            <MailWarning aria-hidden="true" className="size-4" strokeWidth={STROKE} />
          )}
          {u.verified ? 'Email verified' : 'Email not verified'}
        </Chip>
        {u.id === me && <Chip>That’s you</Chip>}
        {!u.setUp && <Chip>Hasn’t set up yet</Chip>}
      </div>

      <div className="mt-6 grid gap-x-10 xl:grid-cols-2">
        <Section title="Account">
          <Row Icon={CalendarPlus} label="Joined" value={fmtDate(u.joined)} />
          <Row Icon={Clock} label="Last active" value={ago(u.lastSeen, now)} highlight />
          <Row Icon={KeyRound} label="Signs in with" value={u.signIn.join(', ') || '—'} />
          <Row Icon={MonitorSmartphone} label="Signed in now on" value={`${u.sessions} ${u.sessions === 1 ? 'device' : 'devices'}`} />
        </Section>

        <Section title="Devices" count={u.devices.length}>
          {u.devices.length ? (
            u.devices.map(d => <Row key={d} Icon={deviceIcon(d)} label={d} />)
          ) : (
            <p className="px-3 py-2 text-sm text-(--a-muted)">None seen yet.</p>
          )}
        </Section>

        <Section title="Uses" count={u.modules.length}>
          {u.modules.length ? (
            u.modules.map(m => <Row key={m} Icon={MODULE_ICON[m] ?? LayoutGrid} label={m} />)
          ) : (
            <p className="px-3 py-2 text-sm text-(--a-muted)">Nothing turned on yet.</p>
          )}
        </Section>

        <Section title="Habits">
          <Row Icon={Save} label="Times saved" value={u.saves.toLocaleString('en-IN')} />
          <Row Icon={Clock} label="Last saved" value={ago(u.savedAt, now)} />
          <Row Icon={Database} label="Data size" value={u.setUp ? `${u.sizeKb.toLocaleString('en-IN')} KB` : '—'} />
          <Row Icon={Palette} label="Look" value={u.theme} />
          <Row Icon={Puzzle} label="Trail solved" value={`${u.trail.solved} of ${u.trail.played}`} />
        </Section>
      </div>

      <Section title="Has set up">
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {made.map(([label, value, Icon]) => (
            <li key={label} className={`flex flex-col gap-2 rounded-3xl bg-(--a-soft) p-3 ${value ? '' : 'opacity-55'}`}>
              <Icon aria-hidden="true" className="size-5" strokeWidth={STROKE} />
              <span>
                <span className="block text-lg leading-none font-bold tabular-nums">{value.toLocaleString('en-IN')}</span>
                <span className="mt-1 block truncate text-xs text-(--a-muted)">{label}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>
      <p className="mt-6 px-3 text-xs text-(--a-muted)">Counts only. People’s amounts, notes and card details are never shown here.</p>
    </article>
  )
}

function Chip({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-(--a-soft) px-3 text-xs font-medium">{children}</span>
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="mt-6 border-t border-(--a-line) pt-5">
      <h3 className="mb-2 px-3 text-sm text-(--a-muted)">
        {title}
        {count !== undefined && ` (${count})`}
      </h3>
      <div className="flex flex-col gap-0.5">{children}</div>
    </section>
  )
}

function Row({ Icon, label, value, highlight }: { Icon: LucideIcon; label: string; value?: string; highlight?: boolean }) {
  return (
    <div
      className={`flex min-h-12 items-center gap-3.5 rounded-full px-3 ${highlight ? 'bg-(--a-soft) shadow-[0_8px_24px_-18px_rgb(0_0_0/0.45)]' : ''}`}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={STROKE} />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {value && <span className="max-w-[55%] shrink-0 truncate text-right text-sm text-(--a-muted)">{value}</span>}
    </div>
  )
}
