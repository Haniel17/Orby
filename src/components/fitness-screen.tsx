'use client'

import { useId, useState, type FormEvent, type PointerEvent } from 'react'
import { Check, Flame, Minus, Plus, Scale, Target, TrendingDown, TrendingUp, X } from 'lucide-react'
import { PageTitle } from '@/components/finance-pages'
import { smoothPath } from '@/components/line-chart'
import { changeOver, goalProgress, KG_MAX, KG_MIN, roundKg, streak, validKg, weighsSince, type Weigh } from '@/lib/fitness'
import { localToday } from '@/lib/money'
import { isoOf } from '@/lib/planner'
import { useOrby } from '@/lib/store'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const dayFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const longDayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayOf = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00Z`))
export const kgText = (kg: number) => `${kg.toFixed(1)} kg`
// A signed change: "−1.2 kg", "+0.4 kg", "No change".
export const changeText = (d: number) => (d === 0 ? 'No change' : `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(1)} kg`)
const todayIso = () => isoOf(localToday())

const RANGES: { label: string; days: number | null }[] = [
  { label: '1W', days: 7 },
  { label: '1M', days: 30 },
  { label: '3M', days: 90 },
  { label: '1Y', days: 365 },
  { label: 'All', days: null },
]

export function FitnessScreen() {
  const { state } = useOrby()
  const today = todayIso()
  const all = state.weights ?? []
  const [range, setRange] = useState(1)
  const days = RANGES[range].days
  const shown = weighsSince(all, today, days)
  const latest = all[all.length - 1]
  const moved = days === null ? (all.length > 1 ? roundKg(latest.kg - all[0].kg) : undefined) : changeOver(all, today, days)

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageTitle title="Fitness" sub="Weigh in each day and watch the line move." />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-stretch">
        <section aria-labelledby="log-heading" className="flex flex-col gap-4 rounded-card bg-surface p-5 md:p-6">
          <h2 id="log-heading" className="text-lg font-semibold text-text">
            Log your weight
          </h2>
          <QuickLog />
        </section>

        <section aria-labelledby="progress-heading" className="flex min-w-0 flex-col gap-4 rounded-card bg-surface p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="progress-heading" className="text-sm font-medium text-muted">
                Progress
              </h2>
              {latest && <p className="text-3xl font-bold tracking-tight text-text tabular-nums">{kgText(latest.kg)}</p>}
              {moved !== undefined && <ChangeChip kg={moved} goal={state.weightGoal} latest={latest.kg} />}
            </div>
            <div role="group" aria-label="Time range" className="flex rounded-pill bg-surface-2 p-1">
              {RANGES.map((r, i) => (
                <button
                  key={r.label}
                  type="button"
                  aria-pressed={range === i}
                  onClick={() => setRange(i)}
                  className={`min-h-9 min-w-10 rounded-pill px-2.5 text-xs font-semibold transition-colors ${focusRing} ${
                    range === i ? 'bg-text text-bg' : 'text-muted hover:text-text'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          {shown.length > 0 ? (
            <WeightChart weighs={shown} goal={state.weightGoal} />
          ) : (
            <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-border p-6 text-center">
              <p className="max-w-60 text-sm text-muted">
                {all.length === 0 ? 'Your graph starts with your first weigh-in.' : 'No weigh-ins in this range yet.'}
              </p>
            </div>
          )}
        </section>
      </div>

      <Stats />
      <History />
    </div>
  )
}

// Green when moving toward the goal, the danger colour when moving away; plain without a goal.
function ChangeChip({ kg, goal, latest }: { kg: number; goal?: number; latest: number }) {
  const toward = goal === undefined || kg === 0 ? undefined : Math.sign(kg) === Math.sign(goal - (latest - kg))
  const Icon = kg < 0 ? TrendingDown : TrendingUp
  return (
    <span
      className={`mt-1 inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-semibold tabular-nums ${
        toward === undefined ? 'bg-surface-2 text-text' : toward ? 'bg-success/15 text-success' : 'bg-danger/12 text-danger'
      }`}
    >
      {kg !== 0 && <Icon aria-hidden="true" className="size-3.5" />}
      {changeText(kg)}
    </span>
  )
}

// The weigh-in form: a big number with − and + to nudge it by 0.1, filled in with that day's weight or the last one,
// so most days are one tap. `compact` (Home) is today only, in one row.
export function QuickLog({ compact = false }: { compact?: boolean }) {
  const { state, logWeight } = useOrby()
  const today = todayIso()
  const all = state.weights ?? []
  const last = all[all.length - 1]
  const onDay = (d: string) => all.find(w => w.date === d)
  const [date, setDate] = useState(today)
  const [text, setText] = useState(() => (onDay(today) ?? last)?.kg.toFixed(1) ?? '')
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const id = useId()
  const logged = onDay(date)

  const parse = (t: string) => (/^\d{2,3}([.,]\d)?$/.test(t.trim()) ? Number(t.trim().replace(',', '.')) : NaN)
  const nudge = (d: number) => {
    const now = parse(text)
    const base = Number.isFinite(now) ? now : (last?.kg ?? 70)
    setText(roundKg(Math.min(KG_MAX, Math.max(KG_MIN, base + d))).toFixed(1))
    setSaved('')
    setError('')
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const kg = parse(text)
    if (!validKg(kg)) return setError(`Type a weight from ${KG_MIN} to ${KG_MAX} kg, like 72.4`)
    logWeight(date, kg)
    setSaved(date === today ? 'Saved for today' : `Saved for ${dayOf(date)}`)
  }

  const stepper = (
    <div className={`flex items-center gap-2 ${compact ? '' : 'lg:flex-1'}`}>
      <StepButton label="0.1 kg less" onClick={() => nudge(-0.1)} big={!compact}>
        <Minus aria-hidden="true" className="size-5" />
      </StepButton>
      <label htmlFor={`${id}-kg`} className="sr-only">
        Weight in kilograms
      </label>
      <div
        className={`relative flex min-w-0 flex-1 items-baseline justify-center rounded-2xl bg-surface-2 ${compact ? 'h-12' : 'h-20 lg:h-auto lg:min-h-20 lg:self-stretch'}`}
      >
        <input
          id={`${id}-kg`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="70.0"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={e => {
            setText(e.target.value)
            setSaved('')
            setError('')
          }}
          className={`h-full w-full min-w-0 rounded-2xl bg-transparent pr-10 pl-4 text-center font-bold tracking-tight text-text tabular-nums placeholder:text-muted/60 ${focusRing} ${
            compact ? 'text-2xl' : 'text-5xl lg:text-6xl'
          }`}
        />
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm font-semibold text-muted">
          kg
        </span>
      </div>
      <StepButton label="0.1 kg more" onClick={() => nudge(0.1)} big={!compact}>
        <Plus aria-hidden="true" className="size-5" />
      </StepButton>
    </div>
  )

  return (
    <form noValidate onSubmit={submit} className={`flex flex-col gap-3 ${compact ? '' : 'flex-1'}`}>
      {stepper}
      {!compact && (
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={`${id}-date`} className="text-sm font-medium text-muted">
            Day
          </label>
          <input
            id={`${id}-date`}
            type="date"
            max={today}
            value={date}
            onChange={e => {
              const d = e.target.value
              if (!d || d > today) return
              setDate(d)
              setSaved('')
              setError('')
              const there = onDay(d)
              if (there) setText(there.kg.toFixed(1))
            }}
            className={`min-h-11 rounded-pill bg-surface-2 px-4 text-sm font-medium text-text ${focusRing}`}
          />
        </div>
      )}
      <p id={`${id}-err`} role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>
      <button
        type="submit"
        className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-pill bg-text px-5 font-semibold text-bg transition-transform active:scale-[0.98] ${focusRing}`}
      >
        <Scale aria-hidden="true" className="size-4" />
        {logged ? (date === today ? 'Update today’s weight' : 'Update weight') : date === today ? 'Save today’s weight' : 'Save weight'}
      </button>
      <p aria-live="polite" className="flex items-center justify-center gap-1.5 text-sm font-medium text-success empty:hidden">
        {saved && (
          <>
            <Check aria-hidden="true" className="size-4" />
            {saved}
          </>
        )}
      </p>
    </form>
  )
}

function StepButton({ label, onClick, big, children }: { label: string; onClick(): void; big: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`grid shrink-0 place-items-center rounded-full bg-surface-2 text-text transition-transform hover:bg-bg active:scale-90 ${focusRing} ${
        big ? 'size-14' : 'size-12'
      }`}
    >
      {children}
    </button>
  )
}

function Stats() {
  const { state } = useOrby()
  const today = todayIso()
  const all = state.weights ?? []
  const week = changeOver(all, today, 7)
  const days = streak(all, today)
  return (
    <ul className="grid grid-cols-2 gap-2.5 md:gap-4 lg:grid-cols-4">
      <Stat
        tone="bg-pastel-3"
        label="Since start"
        Icon={Scale}
        value={all.length > 1 ? changeText(roundKg(all[all.length - 1].kg - all[0].kg)) : '—'}
      >
        {all.length > 0 ? `From ${kgText(all[0].kg)} on ${dayOf(all[0].date)}` : 'No weigh-ins yet'}
      </Stat>
      <Stat
        tone="bg-pastel-2"
        label="This week"
        Icon={week !== undefined && week > 0 ? TrendingUp : TrendingDown}
        value={week === undefined ? '—' : changeText(week)}
      >
        Against a week ago
      </Stat>
      <Stat tone="bg-pastel-1" label="Streak" Icon={Flame} value={`${days} day${days === 1 ? '' : 's'}`}>
        {all.some(w => w.date === today) ? 'Logged today' : days > 0 ? 'Log today to keep it' : 'Weigh in daily to build one'}
      </Stat>
      <GoalStat />
    </ul>
  )
}

function Stat({
  tone,
  label,
  Icon,
  value,
  children,
}: {
  tone: string
  label: string
  Icon: typeof Scale
  value: string
  children: React.ReactNode
}) {
  return (
    <li className={`flex min-w-0 flex-col gap-2 rounded-card p-4 text-on-pastel md:p-5 ${tone}`}>
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold">{label}</span>
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-on-pastel/10">
          <Icon className="size-3.5" />
        </span>
      </span>
      <span className="truncate text-2xl font-bold tracking-tight tabular-nums">{value}</span>
      <span className="text-xs opacity-75">{children}</span>
    </li>
  )
}

function GoalStat() {
  const { state, setWeightGoal } = useOrby()
  const all = state.weights ?? []
  const goal = state.weightGoal
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(goal?.toFixed(1) ?? '')
  const [error, setError] = useState('')
  const progress = goalProgress(all, goal)
  const latest = all[all.length - 1]
  const left = goal !== undefined && latest ? roundKg(Math.abs(latest.kg - goal)) : undefined

  const save = (e: FormEvent) => {
    e.preventDefault()
    const kg = Number(text.trim().replace(',', '.'))
    if (!validKg(kg)) return setError('20 to 400 kg, like 68')
    setWeightGoal(kg)
    setEditing(false)
  }

  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-card bg-pastel-4 p-4 text-on-pastel md:p-5">
      <span className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold">Goal</span>
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-on-pastel/10">
          <Target className="size-3.5" />
        </span>
      </span>
      {editing ? (
        <form noValidate onSubmit={save} className="flex flex-col gap-2">
          <label className="sr-only" htmlFor="goal-kg">
            Goal weight in kilograms
          </label>
          <div className="flex gap-1.5">
            <input
              id="goal-kg"
              inputMode="decimal"
              autoFocus
              placeholder="68"
              value={text}
              aria-invalid={error ? true : undefined}
              onChange={e => {
                setText(e.target.value)
                setError('')
              }}
              className={`min-h-10 w-full min-w-0 rounded-xl bg-on-pastel/10 px-3 text-lg font-bold tabular-nums placeholder:text-on-pastel/40 ${focusRing}`}
            />
            <button
              type="submit"
              className={`min-h-10 shrink-0 rounded-pill bg-on-pastel px-3 text-sm font-semibold text-pastel-4 ${focusRing}`}
            >
              Set
            </button>
          </div>
          <p role="alert" className="text-xs font-medium empty:hidden">
            {error}
          </p>
          <div className="flex gap-3 text-xs font-semibold">
            <button type="button" onClick={() => setEditing(false)} className={`underline underline-offset-2 ${focusRing}`}>
              Cancel
            </button>
            {goal !== undefined && (
              <button
                type="button"
                onClick={() => {
                  setWeightGoal(undefined)
                  setText('')
                  setEditing(false)
                }}
                className={`underline underline-offset-2 ${focusRing}`}
              >
                Remove goal
              </button>
            )}
          </div>
        </form>
      ) : (
        <>
          <span className="truncate text-2xl font-bold tracking-tight tabular-nums">{goal === undefined ? 'None yet' : kgText(goal)}</span>
          {progress !== undefined && (
            <span className="block h-2 rounded-full bg-on-pastel/12">
              <span className="tile-grow-x block h-full rounded-full bg-on-pastel" style={{ width: `${Math.round(progress * 100)}%` }} />
            </span>
          )}
          <span className="flex items-center justify-between gap-2 text-xs">
            <span className="opacity-75">
              {left === undefined ? 'Set a weight to aim for' : left === 0 ? 'Reached' : `${left.toFixed(1)} kg to go`}
            </span>
            <button
              type="button"
              onClick={() => {
                setText(goal?.toFixed(1) ?? '')
                setEditing(true)
              }}
              className={`shrink-0 font-semibold underline underline-offset-2 ${focusRing}`}
            >
              {goal === undefined ? 'Set goal' : 'Change'}
            </button>
          </span>
        </>
      )}
    </li>
  )
}

// Newest first, each with its change from the weigh-in before. Fourteen show until asked for all.
function History() {
  const { state, removeWeight } = useOrby()
  const all = state.weights ?? []
  const [more, setMore] = useState(false)
  if (all.length === 0) return null
  const rows = all.map((w, i) => ({ ...w, diff: i > 0 ? roundKg(w.kg - all[i - 1].kg) : undefined })).reverse()
  const shown = more ? rows : rows.slice(0, 14)
  return (
    <section aria-labelledby="history-heading" className="rounded-card bg-surface p-5 md:p-6">
      <h2 id="history-heading" className="text-lg font-semibold text-text">
        Weigh-ins
      </h2>
      <ul className="mt-3 divide-y divide-border">
        {shown.map(w => (
          <li key={w.date} className="flex min-h-14 items-center gap-3 py-2">
            <span className="min-w-0 flex-1 text-sm font-medium text-text">{longDayFmt.format(new Date(`${w.date}T00:00:00Z`))}</span>
            {w.diff !== undefined && w.diff !== 0 && (
              <span className={`text-xs font-semibold tabular-nums ${w.diff < 0 ? 'text-success' : 'text-muted'}`}>
                {changeText(w.diff)}
              </span>
            )}
            <span className="w-20 text-right text-base font-semibold text-text tabular-nums">{kgText(w.kg)}</span>
            <button
              type="button"
              aria-label={`Remove the weigh-in on ${dayOf(w.date)}`}
              onClick={() => removeWeight(w.date)}
              className={`grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger ${focusRing}`}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {rows.length > 14 && (
        <button
          type="button"
          onClick={() => setMore(m => !m)}
          className={`mt-2 min-h-11 rounded-pill px-2 text-sm font-semibold text-muted hover:text-text ${focusRing}`}
        >
          {more ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </section>
  )
}

const W = 320
const H = 140

// Weight over time: a smooth line spaced by date over a fill that fades down, a dashed goal line, and, from the
// pointer or a finger, a guide with that day's weight; otherwise the latest weight is marked. Plain SVG, with
// labels and dots in HTML so they stay round and sharp when the chart stretches. `compact` drops the axis labels.
export function WeightChart({ weighs, goal, compact = false }: { weighs: Weigh[]; goal?: number; compact?: boolean }) {
  const fillId = `wfill${useId().replace(/:/g, '')}`
  const [at, setAt] = useState<number | null>(null)
  const n = weighs.length
  const ts = weighs.map(w => Date.parse(`${w.date}T00:00:00Z`))
  const span = ts[n - 1] - ts[0]
  const px = (i: number) => (span === 0 ? W / 2 : ((ts[i] - ts[0]) / span) * W)

  // A two-kilo window at least, so a 0.2 kg wobble doesn't look like a cliff. The goal counts when it is near.
  const kgs = weighs.map(w => w.kg)
  let lo = Math.min(...kgs)
  let hi = Math.max(...kgs)
  const goalIn = goal !== undefined && goal >= lo - 3 && goal <= hi + 3
  if (goalIn) {
    lo = Math.min(lo, goal)
    hi = Math.max(hi, goal)
  }
  if (hi - lo < 2) {
    const mid = (hi + lo) / 2
    lo = mid - 1
    hi = mid + 1
  }
  const pad = (hi - lo) * 0.18
  lo -= pad
  hi += pad
  const py = (kg: number) => H - ((kg - lo) / (hi - lo)) * H
  const pts = weighs.map((w, i): [number, number] => [px(i), py(w.kg)])
  const line = n > 1 ? smoothPath(pts) : ''
  const ticks = [0.2, 0.5, 0.8].map(f => roundKg(lo + (hi - lo) * (1 - f)))

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    let best = 0
    for (let i = 1; i < n; i++) if (Math.abs(px(i) - x) < Math.abs(px(best) - x)) best = i
    setAt(best)
  }
  const shown = at ?? n - 1
  const sx = (px(shown) / W) * 100
  const sy = (py(weighs[shown].kg) / H) * 100
  const shift = sx > 78 ? '-100%' : sx < 22 ? '0%' : '-50%'
  const first = weighs[0]
  const last = weighs[n - 1]

  return (
    <figure className="min-w-0 text-text">
      <div
        className={`relative touch-pan-y select-none ${compact ? 'mt-7 h-28' : 'mt-9 h-56 pr-10 md:h-64'}`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setAt(null)}
        onPointerCancel={() => setAt(null)}
        onPointerUp={e => e.pointerType !== 'mouse' && setAt(null)}
      >
        <div className="relative size-full">
          <svg
            role="img"
            aria-label={`Weight from ${dayOf(first.date)} to ${dayOf(last.date)}: ${kgText(first.kg)} to ${kgText(last.kg)}${
              goal !== undefined ? `, goal ${kgText(goal)}` : ''
            }`}
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="tile-reveal size-full overflow-visible"
          >
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity="0.22" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            {!compact &&
              ticks.map(t => (
                <line
                  key={t}
                  x1="0"
                  x2={W}
                  y1={py(t)}
                  y2={py(t)}
                  className="stroke-border"
                  strokeWidth="1"
                  strokeDasharray="2 6"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            {goalIn && (
              <line
                x1="0"
                x2={W}
                y1={py(goal!)}
                y2={py(goal!)}
                className="stroke-success"
                strokeWidth="1.5"
                strokeDasharray="6 5"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {n > 1 && (
              <>
                <path d={`${line} L${W} ${H} L0 ${H} Z`} fill={`url(#${fillId})`} />
                <path
                  d={line}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.75"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </>
            )}
            {at !== null && (
              <line
                x1={px(at)}
                x2={px(at)}
                y1="0"
                y2={H}
                stroke="currentColor"
                strokeOpacity="0.25"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {/* Each day as a small dot when there are few enough to tell apart. */}
          {!compact &&
            n <= 45 &&
            weighs.map((w, i) => (
              <span
                key={w.date}
                aria-hidden="true"
                className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current opacity-40"
                style={{ left: `${(px(i) / W) * 100}%`, top: `${(py(w.kg) / H) * 100}%` }}
              />
            ))}

          {goalIn && !compact && (
            <span
              aria-hidden="true"
              className="absolute left-0 -translate-y-[calc(100%+4px)] rounded-pill bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success"
              style={{ top: `${(py(goal!) / H) * 100}%` }}
            >
              Goal {kgText(goal!)}
            </span>
          )}

          <span
            aria-hidden="true"
            className="tile-pop absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-current shadow-[0_0_0_4px_color-mix(in_oklab,currentColor_15%,transparent)]"
            style={{ left: `${sx}%`, top: `${sy}%` }}
          />
          <span
            aria-hidden="true"
            className="absolute rounded-pill bg-text px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-bg tabular-nums shadow-sm"
            style={{ left: `${sx}%`, top: `${sy}%`, transform: `translate(${shift}, calc(-100% - 12px))` }}
          >
            {kgText(weighs[shown].kg)}
            {(at !== null || compact) && <span className="font-medium opacity-70"> · {dayOf(weighs[shown].date)}</span>}
          </span>
        </div>

        {!compact && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-9">
            {ticks.map(t => (
              <span
                key={t}
                className="absolute right-0 -translate-y-1/2 text-[11px] text-muted tabular-nums"
                style={{ top: `${(py(t) / H) * 100}%` }}
              >
                {t.toFixed(1)}
              </span>
            ))}
          </div>
        )}
      </div>
      {!compact && (
        <figcaption className="mt-3 flex items-center justify-between gap-2 pr-10 text-xs text-muted">
          <span>{dayOf(first.date)}</span>
          {n > 2 && <span>{dayOf(weighs[Math.floor((n - 1) / 2)].date)}</span>}
          <span className="rounded-pill bg-surface-2 px-2 py-0.5 font-medium text-text">{dayOf(last.date)}</span>
        </figcaption>
      )}
    </figure>
  )
}
