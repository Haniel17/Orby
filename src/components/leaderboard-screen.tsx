'use client'

import { useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowRight,
  Check,
  Flame,
  Gauge,
  ListChecks,
  Lock,
  Pencil,
  Puzzle,
  Sun,
  Target,
  Trophy,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { LeaderboardPayload } from '@/app/api/leaderboard/route'
import { initials } from '@/components/avatar'
import { BOARD_NAME_MAX, levelOf, POINTS, STREAKS, TASKS_A_DAY, WAYS } from '@/lib/points'
import { useOrby } from '@/lib/store'

// The points leaderboard (lib/points.ts has the rules, api/leaderboard counts them): this week's race or all time, how
// far the next person is, today's ways to earn, and badges. Joining is a choice, under a name the person picks.

type Period = 'week' | 'all'
type Row = LeaderboardPayload['board'][number]
type Me = NonNullable<LeaderboardPayload['me']>

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const card = 'min-w-0 rounded-card bg-surface p-5 md:p-6'
const MEDALS = ['bg-pastel-3', 'bg-pastel-2', 'bg-pastel-1']
const SHOWN = 50
const num = new Intl.NumberFormat('en-IN')
const pts = (n: number) => `${num.format(n)} ${n === 1 ? 'point' : 'points'}`
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
// By kind of point, and by badge (week and month are the streak badges).
const ICON: Record<string, LucideIcon> = {
  open: Sun,
  money: Wallet,
  task: ListChecks,
  weigh: Activity,
  trail: Puzzle,
  goal: Target,
  budget: Gauge,
  week: Flame,
  month: Flame,
}

async function call(body?: object): Promise<LeaderboardPayload> {
  const res = await fetch('/api/leaderboard', {
    cache: 'no-store',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => null)
  const reply = await res?.json().catch(() => null)
  if (!res?.ok || !reply) throw new Error(reply?.error ?? 'Could not reach the leaderboard. Check your connection and try again.')
  return reply
}

export function LeaderboardScreen() {
  const { saveNow } = useOrby()
  const [data, setData] = useState<LeaderboardPayload | null>(null)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState<Period>('week')
  const [editing, setEditing] = useState(false)

  // A change made a moment ago goes up first, so its points are in the count. Coming back to the tab counts again.
  useEffect(() => {
    let live = true
    const load = async () => {
      try {
        await saveNow()
        const next = await call()
        if (!live) return
        setData(next)
        setError('')
      } catch (e) {
        if (live) setError((e as Error).message)
      }
    }
    const back = () => document.visibilityState === 'visible' && void load()
    void load()
    document.addEventListener('visibilitychange', back)
    return () => {
      live = false
      document.removeEventListener('visibilitychange', back)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open; saveNow is a new function on every change
  }, [])

  const rankOf = (r: Row) => (period === 'week' ? r.weekRank : r.allRank)
  const rows = [...(data?.board ?? [])].sort((a, b) => rankOf(a) - rankOf(b))
  const mine = rows.find(r => r.me)
  const top = rows.filter(r => rankOf(r) <= 3 && r[period] > 0)
  const rest = rows.filter(r => !top.includes(r) && rankOf(r) <= SHOWN)

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Leaderboard</h1>
          <p className="mt-1 text-sm text-muted">
            {data && period === 'week' ? (
              <>
                This week’s race ends in <TimeLeft until={data.endsAt} />.
              </>
            ) : (
              'Points for showing up, never for how much money you have.'
            )}
          </p>
        </div>
        <div role="radiogroup" aria-label="Period" className="grid grid-cols-2 gap-1 rounded-pill bg-surface p-1 max-sm:w-full">
          {(['week', 'all'] as const).map(p => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={period === p}
              onClick={() => setPeriod(p)}
              className={`min-h-10 rounded-pill px-5 text-sm font-semibold transition-colors ${focusRing} ${period === p ? 'bg-text text-bg' : 'text-muted hover:text-text'}`}
            >
              {p === 'week' ? 'This week' : 'All time'}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          {error}
        </p>
      )}

      {!data ? (
        !error && (
          <div aria-busy="true" className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(20rem,1fr)]">
            <div className="h-96 animate-pulse rounded-card bg-surface" />
            <div className="h-64 animate-pulse rounded-card bg-surface" />
          </div>
        )
      ) : (
        <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(20rem,1fr)] lg:items-start">
          <div className="flex min-w-0 flex-col gap-5">
            {!data.me || editing ? (
              <JoinCard
                data={data}
                onDone={next => {
                  setData(next)
                  setEditing(false)
                }}
                onCancel={editing ? () => setEditing(false) : undefined}
              />
            ) : (
              mine && <MyCard me={data.me} row={mine} rows={rows} period={period} rank={rankOf} onEdit={() => setEditing(true)} />
            )}
            <section aria-labelledby="race-heading" className={card}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="race-heading" className="text-lg font-semibold text-text">
                  {period === 'week' ? 'This week’s race' : 'All-time points'}
                </h2>
                <p className="text-sm text-muted">
                  {data.people} {data.people === 1 ? 'person' : 'people'}
                </p>
              </div>
              {rows.length === 0 ? (
                <p className="mt-2 text-sm text-muted">Nobody has joined yet. Go first and take the top spot.</p>
              ) : (
                <>
                  {top.length > 0 && <Podium key={period} top={top} period={period} />}
                  <ol className="mt-3 flex flex-col gap-0.5">
                    {rest.map((r, i) => (
                      <BoardRow key={`${period}-${rankOf(r)}`} row={r} rank={rankOf(r)} points={r[period]} i={i} />
                    ))}
                    {mine && rankOf(mine) > SHOWN && <BoardRow row={mine} rank={rankOf(mine)} points={mine[period]} i={0} />}
                  </ol>
                </>
              )}
            </section>
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Ways me={data.me} />
            {data.me && <Badges me={data.me} />}
          </div>
        </div>
      )}
    </div>
  )
}

function TimeLeft({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])
  const hours = Math.max(1, Math.ceil((until - now) / 3_600_000))
  return <>{hours > 24 ? days(Math.ceil(hours / 24)) : `${hours} ${hours === 1 ? 'hour' : 'hours'}`}</>
}

function Face({ row, className }: { row: Row; className: string }) {
  return row.photo ? (
    // eslint-disable-next-line @next/next/no-img-element -- a small data URL; next/image adds nothing here
    <img src={row.photo} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-pastel-4 text-sm font-semibold text-on-pastel ${className}`}
    >
      {initials(row.name)}
    </span>
  )
}

// Second, first, third, on steps that rise into place. Read out in rank order.
function Podium({ top, period }: { top: Row[]; period: Period }) {
  return (
    <ol className="mt-6 grid grid-cols-3 items-end gap-2 sm:gap-4">
      {top.map((r, i) => (
        <li
          key={i}
          className={`flex min-w-0 flex-col items-center text-center ${['col-start-2', 'col-start-1', 'col-start-3'][i]} row-start-1`}
        >
          <span className="relative">
            <Face row={r} className={i === 0 ? 'size-18' : 'size-14'} />
            {i === 0 && (
              <span className="absolute -top-2 -right-2 grid size-8 place-items-center rounded-full bg-pastel-3 text-on-pastel ring-4 ring-surface">
                <Trophy aria-hidden="true" className="size-4" />
              </span>
            )}
          </span>
          <span className="mt-2 w-full truncate text-sm font-semibold text-text">{r.me ? 'You' : r.name}</span>
          <span className="text-xs text-muted tabular-nums">{pts(r[period])}</span>
          <span
            className={`podium-step mt-2 grid w-full place-items-center rounded-t-2xl text-2xl font-bold text-on-pastel ${MEDALS[i]} ${['h-28', 'h-20', 'h-14'][i]}`}
            style={{ '--i': 2 - i } as CSSProperties}
          >
            {i + 1}
          </span>
        </li>
      ))}
    </ol>
  )
}

function BoardRow({ row, rank, points, i }: { row: Row; rank: number; points: number; i: number }) {
  return (
    <li
      style={{ '--i': Math.min(i, 12) } as CSSProperties}
      className={`trail-row flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 ${row.me ? 'bg-surface-2' : ''}`}
    >
      <span className="w-7 shrink-0 text-center text-sm font-bold text-muted tabular-nums">{rank}</span>
      <Face row={row} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium text-text">
          {row.name}
          {row.me && <span className="font-normal text-muted"> (you)</span>}
        </span>
        <span className="block text-xs text-muted">Level {row.level}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold text-text tabular-nums">{num.format(points)}</span>
    </li>
  )
}

// Where you stand and the one thing that moves you up.
function MyCard({
  me,
  row,
  rows,
  period,
  rank,
  onEdit,
}: {
  me: Me
  row: Row
  rows: Row[]
  period: Period
  rank: (r: Row) => number
  onEdit: () => void
}) {
  const level = levelOf(row.all)
  const above = rows.filter(r => rank(r) < rank(row)).at(-1)
  const nextStreak = Object.keys(STREAKS)
    .map(Number)
    .find(n => n > me.streak)
  return (
    <section aria-label="Your place" className="flex min-w-0 flex-col gap-5 rounded-card bg-hero p-5 text-on-hero md:p-6">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium opacity-80">{me.name}</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight">#{rank(row)}</p>
          <p className="mt-1 text-sm opacity-80">{pts(row[period])}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="inline-flex h-11 items-center gap-1.5 rounded-pill bg-white/10 px-4 text-sm font-semibold">
            <Flame aria-hidden="true" className="size-4" />
            {days(me.streak)}
          </span>
          <button
            type="button"
            onClick={onEdit}
            className={`grid size-11 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20 ${focusRing}`}
          >
            <Pencil aria-hidden="true" className="size-4" />
            <span className="sr-only">Change your name here, or leave</span>
          </button>
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <p className="font-semibold">
            Level {level.level} · {level.title}
          </p>
          <p className="opacity-80">{pts(level.to - row.all)} to go</p>
        </div>
        <div
          role="progressbar"
          aria-label={`Progress to level ${level.level + 1}`}
          aria-valuemin={level.from}
          aria-valuemax={level.to}
          aria-valuenow={row.all}
          className="mt-2 h-2.5 overflow-hidden rounded-pill bg-white/15"
        >
          <span
            className="block h-full rounded-pill bg-on-hero"
            style={{ width: `${((row.all - level.from) / (level.to - level.from)) * 100}%` }}
          />
        </div>
      </div>
      <p className="text-sm">
        {above ? (
          <>
            <strong>{pts(above[period] - row[period] + 1)}</strong> to pass {above.name} for #{rank(above)}.
          </>
        ) : rows.length > 1 ? (
          'You’re in front. Keep it.'
        ) : (
          'You’re the first one here.'
        )}{' '}
        {nextStreak && (
          <span className="opacity-80">
            {nextStreak - me.streak} more {nextStreak - me.streak === 1 ? 'day' : 'days'} in a row brings +{STREAKS[nextStreak]}.
          </span>
        )}
      </p>
    </section>
  )
}

function JoinCard({
  data,
  onDone,
  onCancel,
}: {
  data: LeaderboardPayload
  onDone: (d: LeaderboardPayload) => void
  onCancel?: () => void
}) {
  const { state } = useOrby()
  const [name, setName] = useState(data.me?.name ?? data.suggested)
  const [showPhoto, setShowPhoto] = useState(data.me?.showPhoto ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(body: object) {
    setBusy(true)
    setError('')
    try {
      onDone(await call(body))
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  const join = (e: FormEvent) => {
    e.preventDefault()
    void send({ action: 'join', name, showPhoto })
  }
  const leave = () => {
    if (window.confirm('Leave the leaderboard? Your name comes off it and all your points are erased. This can’t be undone.'))
      void send({ action: 'leave' })
  }

  return (
    <form onSubmit={join} noValidate className={`${card} flex flex-col gap-4`}>
      <div>
        <h2 className="text-lg font-semibold text-text">{data.me ? 'How others see you' : 'Join the race'}</h2>
        <p className="mt-1 text-sm text-muted">
          {data.me
            ? 'This name, your points and level are all anyone sees.'
            : 'Others see the name you pick, your points and level. Never your email, your money or anything you’ve entered.'}
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="board-name" className="text-sm font-medium text-text">
          Name on the board
        </label>
        <input
          id="board-name"
          value={name}
          maxLength={BOARD_NAME_MAX}
          autoComplete="off"
          onChange={e => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'board-name-error' : undefined}
          className={`w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text ${focusRing}`}
        />
        {error && (
          <p id="board-name-error" role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      {state.profile.photo && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-text">
          <input
            type="checkbox"
            checked={showPhoto}
            onChange={e => setShowPhoto(e.target.checked)}
            className="size-5 shrink-0 accent-current"
          />
          Show my profile picture too
        </label>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy}
          className={`min-h-12 flex-1 rounded-pill bg-accent px-6 font-semibold whitespace-nowrap text-on-accent disabled:opacity-60 ${focusRing}`}
        >
          {busy ? 'One moment…' : data.me ? 'Save' : 'Join the leaderboard'}
        </button>
        {onCancel && (
          <>
            <button
              type="button"
              onClick={onCancel}
              className={`min-h-12 rounded-pill bg-surface-2 px-5 font-semibold text-text ${focusRing}`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={leave}
              className={`min-h-12 rounded-pill bg-surface-2 px-5 font-semibold text-danger ${focusRing}`}
            >
              Leave
            </button>
          </>
        )}
      </div>
    </form>
  )
}

function Ways({ me }: { me: Me | null }) {
  const today = Object.values(me?.today ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0)
  return (
    <section aria-labelledby="ways-heading" className={card}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="ways-heading" className="text-lg font-semibold text-text">
          Ways to earn
        </h2>
        {me && <p className="text-sm text-muted">{pts(today)} today</p>}
      </div>
      <ul className="-mx-2 mt-2 flex flex-col">
        {WAYS.map(w => {
          const Icon = ICON[w.kind]
          const got = me?.today[w.kind] ?? 0
          const done = w.kind === 'task' ? got >= POINTS.task * TASKS_A_DAY : got > 0
          return (
            <li key={w.kind}>
              <Link
                href={w.href}
                className={`flex min-h-14 items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-surface-2 ${focusRing}`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-10 shrink-0 place-items-center rounded-xl ${done ? 'bg-pastel-3 text-on-pastel' : 'bg-surface-2 text-text'}`}
                >
                  {done ? <Check className="size-[1.125rem]" /> : <Icon className="size-[1.125rem]" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-text">{w.label}</span>
                  <span className="block text-sm text-muted">{done ? 'Done today' : w.detail}</span>
                </span>
                <span className="shrink-0 text-sm font-semibold text-text tabular-nums">+{POINTS[w.kind]}</span>
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Badges({ me }: { me: Me }) {
  return (
    <section aria-labelledby="badges-heading" className={card}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="badges-heading" className="text-lg font-semibold text-text">
          Badges
        </h2>
        <p className="text-sm text-muted">
          {me.badges.filter(b => b.have >= b.need).length} of {me.badges.length}
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5">
        {me.badges.map((b, i) => {
          const won = b.have >= b.need
          const Icon = ICON[b.id]
          return (
            <li key={b.id} className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className={`grid size-11 shrink-0 place-items-center rounded-full ${won ? `${MEDALS[i % 3]} text-on-pastel` : 'bg-surface-2 text-muted'}`}
              >
                {won ? <Icon className="size-5" /> : <Lock className="size-4" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-text">{b.label}</span>
                <span className="block text-xs text-muted">{b.detail}</span>
                {!won && b.need > 1 && (
                  <span className="mt-0.5 block text-xs font-medium text-text tabular-nums">
                    {b.have} / {b.need}
                  </span>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
