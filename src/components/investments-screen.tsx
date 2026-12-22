'use client'

import { useId, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import {
  CalendarClock,
  ChartColumnBig,
  ChartLine,
  ChartPie,
  ChevronDown,
  HandCoins,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { InvestmentQuickAdd, parseQty } from '@/components/add-investment-sheet'
import { LineChart, type LinePoint } from '@/components/line-chart'
import { MarketClock } from '@/components/market-clock'
import { Amount } from '@/components/money'
import { formatINR, formatUSD, holdingValue, localToday, maturityValue, parseRupees, percentShares } from '@/lib/money'
import {
  ASSET_TYPES,
  RANGES,
  chartSeries,
  contributions,
  costOf,
  daysToMaturity,
  gainLoss,
  holdingInr,
  inRange,
  summarize,
  topContributors,
  type AssetType,
  type Gain,
  type PortfolioSummary,
  type Range,
} from '@/lib/portfolio'
import { checkSale, saleLeft, saleProceeds, type Sale } from '@/lib/investing'
import { useOrby, type GrowwFeed } from '@/lib/store'
import type { FixedDeposit, Holding } from '@/lib/types'

const TABS: { value: AssetType; label: string; empty: string }[] = [
  { value: 'in-stock', label: 'Indian stocks', empty: 'No Indian stocks yet.' },
  { value: 'us-stock', label: 'US stocks', empty: 'No US stocks yet.' },
  { value: 'mutual-fund', label: 'Mutual funds', empty: 'No mutual funds yet.' },
]

// Fixed deposits live in Finance › Fixed deposits (and still count in net worth); this page is stocks and funds only.
const SHOWN_TYPES: AssetType[] = ASSET_TYPES.filter(t => t !== 'fd')

const TYPE_LABEL: Record<AssetType, string> = {
  'in-stock': 'Indian stocks',
  'us-stock': 'US stocks',
  'mutual-fund': 'Mutual funds',
  fd: 'Fixed deposits',
}

// Unpicked donut segments are greys of different depth, so the picked one is the only colour, as in the reference.
const GREY: Record<AssetType, string> = {
  'in-stock': 'text-muted/60',
  'us-stock': 'text-muted/40',
  'mutual-fund': 'text-muted/75',
  fd: 'text-muted/25',
}

type View = 'growth' | 'allocation' | 'contributors'
const VIEWS: { value: View; label: string; Icon: LucideIcon }[] = [
  { value: 'growth', label: 'Growth', Icon: ChartLine },
  { value: 'allocation', label: 'Allocation', Icon: ChartPie },
  { value: 'contributors', label: 'Top contributors', Icon: ChartColumnBig },
]

const RANGE_NAME: Record<Range, string> = { '1M': 'last month', '3M': 'last 3 months', '1Y': 'last year', ALL: 'all time' }

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const shortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 })
const compactINR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 })
const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`))
const shortDate = (iso: string) => shortFmt.format(new Date(`${iso}T00:00:00Z`))
const rupeesPerUsd = (rate: number) => formatINR(Math.round(rate * 100))
const signOf = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '')
const toneOf = (n: number) => (n > 0 ? 'text-success' : n < 0 ? 'text-danger' : 'text-muted')
const PILL_TONE = (n: number) => (n > 0 ? 'bg-success/15 text-success' : n < 0 ? 'bg-danger/15 text-danger' : 'bg-surface text-muted')

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
// A segment of the grey range picker: the chosen one lifts to a lighter grey, as in the reference.
const chip = (active: boolean) =>
  `h-8 min-w-0 flex-1 rounded-pill px-3 text-[0.8125rem] font-medium tabular-nums transition-colors duration-200 ${focusRing} ${
    active ? 'bg-surface-2 font-semibold text-text shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]' : 'text-muted hover:text-text'
  }`

export function InvestmentsScreen() {
  const { state, groww, refreshGroww } = useOrby()
  const [tab, setTab] = useState<AssetType>('in-stock')
  const [range, setRange] = useState<Range>('ALL')
  const [view, setView] = useState<View>('growth')
  const asOf = localToday().toISOString().slice(0, 10)
  const usdInr = state.usdInr.rate
  // With Groww connected, Indian stocks are Groww's (state.holdings, from withGroww); the rest is entered by hand.
  const live = groww.status === 'ok'
  const summary = summarize({ holdings: state.holdings, fds: [], usdInr, sales: state.sales })
  const priceDate = state.holdings.reduce((latest, h) => (h.priceDate > latest ? h.priceDate : latest), '')
  const series = chartSeries({ holdings: state.holdings, fds: [], usdInr, asOf, tab })

  // Until Groww answers, show nothing rather than numbers that are about to be replaced.
  if (groww.status === 'loading')
    return (
      <div aria-busy="true" className="flex flex-col gap-4">
        <h1 id="investments-heading" className="text-xl font-semibold text-text">
          Investments
        </h1>
        <GrowwStatus feed={groww} onRefresh={refreshGroww} />
      </div>
    )

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
      <InvestmentQuickAdd />
      <section aria-labelledby="investments-heading" className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-8">
        <Headline summary={summary} view={view} onView={setView} />
        {view === 'growth' && <GrowthView tab={tab} series={series} range={range} onRange={setRange} asOf={asOf} />}
        {view === 'allocation' && <AllocationView summary={summary} asOf={asOf} />}
        {view === 'contributors' && <ContributorsView holdings={state.holdings} usdInr={usdInr} />}
      </section>
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <HoldingsCard
          tab={tab}
          onTab={setTab}
          holdings={state.holdings}
          sales={state.sales ?? []}
          usdInr={usdInr}
          summary={summary}
          live={live}
          note={[
            live ? 'Indian stocks from Groww' : priceDate && `Prices as of ${fmtDate(priceDate)}`,
            `1 USD = ${rupeesPerUsd(usdInr)} (${shortDate(state.usdInr.date)} rate)`,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <GrowwStatus feed={groww} onRefresh={refreshGroww} />
        <MarketClock />
      </div>
    </div>
  )
}

function Headline({ summary, view, onView }: { summary: PortfolioSummary; view: View; onView: (v: View) => void }) {
  const invested = SHOWN_TYPES.reduce((sum, t) => sum + summary.byType[t].invested, 0)
  const { amount, pct } = summary.gain
  const Trend = amount < 0 ? TrendingDown : TrendingUp
  // Paise sit smaller and quieter than the rupees.
  const text = formatINR(summary.value)
  const dot = text.lastIndexOf('.')
  const whole = dot === -1 ? text : text.slice(0, dot)
  const fraction = dot === -1 ? '' : text.slice(dot)

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h1 id="investments-heading" className="text-xl font-semibold text-text">
          Investments
        </h1>
        <div role="group" aria-label="Chart" className="flex shrink-0 gap-1 rounded-pill bg-surface p-1">
          {VIEWS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              title={label}
              onClick={() => onView(value)}
              className={`grid size-9 place-items-center rounded-pill transition-colors ${focusRing} ${
                view === value ? 'bg-surface-2 text-accent' : 'text-muted hover:text-text'
              }`}
            >
              <Icon aria-hidden="true" className="size-[1.125rem]" />
              <span className="sr-only">{label}</span>
            </button>
          ))}
        </div>
      </div>
      <p className="mt-4 text-sm text-muted">Total value</p>
      <p className="mt-1 text-[clamp(2.25rem,11vw,3.25rem)] leading-none font-bold tracking-tight whitespace-nowrap text-text tabular-nums">
        {whole}
        {fraction && <span className="text-[0.5em] font-semibold text-muted">{fraction}</span>}
      </p>
      {/* The return and what it is on, in one line: the sign and percentage are text, so colour is never the only cue. */}
      <p className="mt-3.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm tabular-nums">
        <span className={`inline-flex items-center gap-1 rounded-pill px-2.5 py-1 font-semibold ${PILL_TONE(amount)}`}>
          <Trend aria-hidden="true" className="size-3.5 shrink-0" />
          {signOf(amount)}
          {formatINR(Math.abs(amount))}
          {pct !== null && ` (${Math.abs(pct).toFixed(2)}%)`}
        </span>
        <span className="text-muted">on {formatINR(invested)} invested</span>
      </p>
    </div>
  )
}

const addPill = `inline-flex h-12 items-center justify-center gap-1.5 rounded-pill px-4 text-sm font-semibold whitespace-nowrap transition-[background-color,filter,transform] active:scale-[0.97] ${focusRing}`

const STEP_GAP_MS = 2 * 86_400_000

function GrowthView({
  tab,
  series,
  range,
  onRange,
  asOf,
}: {
  tab: AssetType
  series: { date: string; value: number }[]
  range: Range
  onRange: (r: Range) => void
  asOf: string
}) {
  const shown = inRange(series, range, asOf)
  // Value holds until the next known date, so a gap is drawn flat then a step, never as an invented slope.
  const points: LinePoint[] = shown.flatMap((p, i) => {
    const t = Date.parse(`${p.date}T00:00:00Z`)
    const prev = shown[i - 1]
    const pt = { x: shortDate(p.date), y: p.value, t }
    if (!prev || t - Date.parse(`${prev.date}T00:00:00Z`) <= STEP_GAP_MS) return [pt]
    return [{ x: shortDate(p.date), y: prev.value, t: t - 1 }, pt]
  })
  const what = TABS.find(t => t.value === tab)?.label ?? 'Value'
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Which line this is: the chart follows the tab picked in Holdings. */}
      <p className="text-sm text-muted">
        <span className="font-semibold text-text">{what}</span> · {RANGE_NAME[range]}
      </p>
      {points.length >= 2 ? (
        <div className="pt-6">
          <LineChart
            series={[{ label: what, points, colorClass: 'text-accent' }]}
            ariaLabel={`${what}, ${RANGE_NAME[range]}`}
            formatY={y => formatINR(y)}
            yDomain="auto"
            smooth
            marker
            tall
            legend={false}
          />
        </div>
      ) : (
        <p className="grid h-56 place-items-center rounded-card bg-surface text-sm text-muted">Not enough history for this range yet.</p>
      )}
      <div role="group" aria-label="Chart range" className="flex gap-1 rounded-pill bg-surface p-1">
        {RANGES.map(r => (
          <button key={r} type="button" aria-pressed={range === r} onClick={() => onRange(r)} className={chip(range === r)}>
            {r === 'ALL' ? 'All' : r}
          </button>
        ))}
      </div>
    </div>
  )
}

// SVG geometry for the donut, in a square viewBox centred on 0,0 so it never stretches.
const R = 78
const STROKE = 20
const C = 2 * Math.PI * R
const GAP = 7

function AllocationView({ summary, asOf }: { summary: PortfolioSummary; asOf: string }) {
  const values = SHOWN_TYPES.map(t => summary.byType[t].value)
  const shares = percentShares(values)
  const total = values.reduce((a, b) => a + b, 0)
  const [picked, setPicked] = useState<AssetType>(() => SHOWN_TYPES[values.indexOf(Math.max(...values))])
  const pickedIndex = SHOWN_TYPES.indexOf(picked)

  if (total <= 0) return <p className="grid h-56 place-items-center rounded-card bg-surface text-sm text-muted">No investments yet.</p>

  const segments = SHOWN_TYPES.map((t, i) => ({
    t,
    i,
    frac: values[i] / total,
    start: values.slice(0, i).reduce((a, b) => a + b, 0) / total,
  })).filter(s => s.frac > 0)
  const gap = segments.length > 1 ? GAP : 0

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-sm text-muted">Portfolio allocation as of {fmtDate(asOf)}</p>
      <div className="relative mx-auto w-full max-w-[18rem]">
        <svg viewBox="-125 -125 250 250" aria-hidden="true" className="block aspect-square w-full">
          {segments.map(s => {
            const active = s.t === picked
            const len = Math.max(s.frac * C - gap, 1)
            return (
              <circle
                key={s.t}
                r={R}
                fill="none"
                stroke="currentColor"
                strokeWidth={active ? STROKE + 8 : STROKE}
                strokeDasharray={`${len} ${C}`}
                strokeDashoffset={-(s.start * C + gap / 2)}
                transform="rotate(-90)"
                className={`transition-[stroke-width,color] duration-300 ${active ? 'text-accent' : GREY[s.t]}`}
              />
            )
          })}
          {segments.map(s => {
            const a = (s.start + s.frac / 2) * 2 * Math.PI - Math.PI / 2
            return (
              <text
                key={s.t}
                x={Math.cos(a) * 112}
                y={Math.sin(a) * 112}
                textAnchor="middle"
                dominantBaseline="middle"
                className={`text-[11px] font-medium ${s.t === picked ? 'fill-text' : 'fill-muted'}`}
              >
                {shares[s.i]}%
              </text>
            )
          })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div className="max-w-[9rem]">
            <p className="text-sm font-semibold text-text">
              {TYPE_LABEL[picked]} {shares[pickedIndex]}%
            </p>
            <Amount paise={values[pickedIndex]} className="mt-0.5 block text-xs text-muted" />
          </div>
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-2">
        {SHOWN_TYPES.map((t, i) => (
          <li key={t} className="min-w-0">
            <button
              type="button"
              aria-pressed={t === picked}
              onClick={() => setPicked(t)}
              className={`flex w-full min-w-0 items-center gap-2.5 rounded-2xl p-3 text-left transition-colors ${focusRing} ${
                t === picked ? 'bg-surface-2' : 'bg-surface hover:bg-surface-2'
              }`}
            >
              <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${t === picked ? 'bg-accent' : 'bg-muted/50'}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-text">{TYPE_LABEL[t]}</span>
                <span className="block truncate text-xs text-muted tabular-nums">
                  {formatINR(values[i])} · {shares[i]}%
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

const BAR_MAX = 176

function ContributorsView({ holdings, usdInr }: { holdings: Holding[]; usdInr: number }) {
  const top = topContributors(contributions(holdings, usdInr), 5)
  const biggest = Math.max(1, ...top.map(c => Math.abs(c.gain.amount)))
  const symbol = (id: string) => holdings.find(h => h.id === id)?.symbol ?? ''

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-sm text-muted">Top contributors to your return, in rupees</p>
      {top.length === 0 ? (
        <p className="grid h-56 place-items-center rounded-card bg-surface text-sm text-muted">No stocks or funds yet.</p>
      ) : (
        <ul className="flex h-64 items-end gap-2">
          {top.map(c => {
            const { amount, pct } = c.gain
            const fill = amount < 0 ? 'from-danger/25 to-danger' : 'from-accent/25 to-accent'
            const full = `${signOf(amount)}${formatINR(Math.abs(amount))}${pct === null ? '' : ` (${signOf(amount)}${Math.abs(pct).toFixed(1)}%)`}`
            return (
              <li key={c.id} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                <div aria-hidden="true" className="w-full min-w-0 text-center">
                  <p className="truncate text-xs font-semibold text-text" title={c.name}>
                    {symbol(c.id) || c.name}
                  </p>
                  <p className={`truncate text-[0.6875rem] font-medium tabular-nums ${toneOf(amount)}`}>
                    {signOf(amount)}
                    {compactINR.format(Math.abs(amount) / 100)}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={`block w-full max-w-16 rounded-t-2xl rounded-b-md bg-linear-to-t ${fill}`}
                  style={{ height: `${Math.max(8, Math.round((Math.abs(amount) / biggest) * BAR_MAX))}px` }}
                />
                <span className="sr-only">
                  {c.name}: {full}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// The nearest fixed deposit still to mature: a real date the user may want to act on, nothing more.
function MaturityNote({ fds, asOf }: { fds: FixedDeposit[]; asOf: string }) {
  const next = fds
    .map(f => ({ f, days: daysToMaturity(f, asOf) }))
    .filter(x => x.days >= 0)
    .sort((a, b) => a.days - b.days)[0]
  if (!next) return null
  const { f, days } = next
  return (
    <section aria-label="Next maturity" className="flex min-w-0 items-center gap-3 rounded-card bg-surface p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
        <CalendarClock aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted">
          <span className="font-semibold text-text">Next maturity</span> · {fmtDate(f.maturityDate)}
        </p>
        <p className="text-sm text-text">
          {f.bank} fixed deposit {days === 0 ? 'matures today' : `matures in ${days} ${days === 1 ? 'day' : 'days'}`}, about{' '}
          {formatINR(maturityValue(f))}.
        </p>
      </div>
    </section>
  )
}

function GainLine({ gain, format }: { gain: Gain; format: (minor: number) => string }) {
  // The sign and percentage are text, so colour is never the only cue. A span, as it sits inside the row's button.
  const pct = gain.pct === null ? '' : ` (${signOf(gain.amount)}${Math.abs(gain.pct).toFixed(1)}%)`
  return (
    <span className={`mt-0.5 block text-xs font-semibold whitespace-nowrap tabular-nums ${toneOf(gain.amount)}`}>
      {signOf(gain.amount)}
      {format(Math.abs(gain.amount))}
      {pct}
    </span>
  )
}

function HoldingsCard({
  tab,
  onTab,
  holdings,
  sales,
  usdInr,
  summary,
  live,
  note,
}: {
  tab: AssetType
  onTab: (t: AssetType) => void
  holdings: Holding[]
  sales: Sale[]
  usdInr: number
  summary: PortfolioSummary
  live: boolean // Groww is connected: its Indian stocks can't be added by hand
  note: string // where the prices and the dollar rate come from
}) {
  const current = TABS.find(t => t.value === tab) ?? TABS[0]
  const shownHoldings = holdings.filter(h => h.kind === tab)
  const tabValue = summary.byType[tab].value
  const groww = live && tab === 'in-stock'
  const empty = shownHoldings.length === 0

  return (
    <section aria-labelledby="holdings-heading" className="flex min-w-0 flex-col gap-4 rounded-card bg-surface p-5">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="min-w-0">
          {/* Focus lands here after a holding is removed, so it is never lost. */}
          <h2 id="holdings-heading" tabIndex={-1} className="text-lg font-semibold text-text focus:outline-none">
            Holdings
          </h2>
          <Amount paise={tabValue} className="block text-sm whitespace-nowrap text-muted" />
        </div>
        {/* Groww's Indian stocks can't be added by hand, so from that tab Add opens a US stock. */}
        <Link
          href={`/investments?add=${groww ? 'us-stock' : tab}`}
          scroll={false}
          className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-pill bg-accent px-4 text-sm font-semibold text-on-accent transition-[filter,transform] hover:brightness-110 active:scale-[0.97] ${focusRing}`}
        >
          <Plus aria-hidden="true" className="size-4" />
          Add
          <span className="sr-only">{groww ? ' a US stock' : ` to ${current.label.toLowerCase()}`}</span>
        </Link>
      </div>
      {/* Underlined tabs, as in the reference; one scrolling row on a phone. */}
      <div
        role="group"
        aria-label="Investment type"
        className="-mx-5 flex gap-5 overflow-x-auto border-b border-border px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map(t => (
          <button
            key={t.value}
            type="button"
            aria-pressed={tab === t.value}
            onClick={() => onTab(t.value)}
            className={`-mb-px shrink-0 border-b-2 pt-1 pb-2.5 text-sm whitespace-nowrap transition-colors ${focusRing} ${
              tab === t.value ? 'border-text font-semibold text-text' : 'border-transparent font-medium text-muted hover:text-text'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {empty ? (
        <p className="py-6 text-center text-sm text-muted">{groww ? 'No Indian stocks in your Groww account.' : current.empty}</p>
      ) : (
        <ul className="-mt-1 flex flex-col divide-y divide-border">
          {shownHoldings.map(h => (
            <HoldingRow key={h.id} h={h} usdInr={usdInr} />
          ))}
        </ul>
      )}
      <SoldList kind={tab as Holding['kind']} sales={sales.filter(s => s.kind === tab)} />
      <p className="border-t border-border pt-3 text-xs text-muted">{note}</p>
    </section>
  )
}

// A monogram disc stands in for a logo: no third-party marks.
function Monogram({ text }: { text: string }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-[0.625rem] font-bold tracking-tight text-text"
    >
      {text
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 4)
        .toUpperCase()}
    </span>
  )
}

function HoldingRow({ h, usdInr }: { h: Holding; usdInr: number }) {
  const { state, setPrice, setGrowwPrice, removeHolding } = useOrby()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [selling, setSelling] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const panelId = useId()
  const usd = h.kind === 'us-stock'
  const fmt = usd ? formatUSD : formatINR
  const native = holdingValue(h)
  const cost = costOf(h)
  const inr = holdingInr(h, usdInr).value
  const unit = h.kind === 'mutual-fund' ? 'unit' : 'share'
  // Groww owns a Groww holding's quantity and cost; its price can still be typed in, and cleared back to Groww's.
  const fromGroww = h.id.startsWith('groww-')
  const ownPrice = fromGroww && state.growwPrices?.[h.id] !== undefined

  function save(e: FormEvent) {
    e.preventDefault()
    const parsed = parseRupees(text.replace(/^\$\s*/, ''))
    if (!parsed.ok) return setError(parsed.error)
    if (parsed.paise <= 0) return setError('Enter a price above zero.')
    if (fromGroww) setGrowwPrice(h.id, parsed.paise)
    else setPrice(h.id, parsed.paise)
    setEditing(false)
  }

  return (
    <li className="min-w-0">
      {/* The row itself opens the details and actions, so the list stays one clean line per holding. */}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen(o => !o)
          setEditing(false)
          setConfirming(false)
          setSelling(false)
        }}
        className={`-mx-2 flex w-[calc(100%+1rem)] min-w-0 items-center gap-3 rounded-2xl px-2 py-3.5 text-left transition-colors hover:bg-surface-2/60 ${focusRing}`}
      >
        <Monogram text={h.symbol} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-sm font-semibold text-pretty text-text" title={h.name}>
            {h.name}
          </span>
          <span className="block truncate text-xs text-muted tabular-nums">
            {qtyFmt.format(h.quantity)} {h.quantity === 1 ? unit : `${unit}s`}
            <span className="max-sm:hidden"> · {fmt(h.price)}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end text-right">
          {usd ? (
            <Amount cents={native} className="text-sm font-semibold whitespace-nowrap text-text" />
          ) : (
            <Amount paise={native} className="text-sm font-semibold whitespace-nowrap text-text" />
          )}
          <GainLine gain={gainLoss(native, cost)} format={fmt} />
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-muted transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {/* Opens by growing its row from 0fr to 1fr, so the height animates without measuring. */}
      <div
        id={panelId}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="mb-3.5 flex flex-col gap-3 rounded-2xl bg-bg p-3.5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <Detail label="Bought at">
                {fmt(h.buyPrice)} a {unit}
              </Detail>
              <Detail label={`Price on ${shortDate(h.priceDate)}`}>
                {fmt(h.price)} a {unit}
              </Detail>
              <Detail label="Invested">{fmt(cost)}</Detail>
              {usd && <Detail label="In rupees">≈ {formatINR(inr)}</Detail>}
            </dl>
            {selling ? (
              <SellForm h={h} onDone={() => setSelling(false)} />
            ) : editing ? (
              priceFormFor({
                id: `price-${h.id}`,
                unit,
                usd,
                placeholder: fmt(h.price).replace(/[^0-9.,]/g, ''),
                text,
                error,
                onText: v => {
                  setText(v)
                  setError('')
                },
                onSave: save,
                onCancel: () => setEditing(false),
              })
            ) : confirming ? (
              <div role="group" aria-labelledby={`remove-${h.id}`} className="sheet-confirm rounded-xl bg-danger/10 p-3">
                <p id={`remove-${h.id}`} className="text-sm font-semibold text-text">
                  Remove {h.name}?
                </p>
                <p className="mt-0.5 text-xs text-muted">It leaves your totals and charts. You can add it again any time.</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => setConfirming(false)}
                    className={`h-9 flex-1 rounded-pill bg-surface-2 text-xs font-semibold text-text ${focusRing}`}
                  >
                    Keep
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      removeHolding(h.id)
                      document.getElementById('holdings-heading')?.focus()
                    }}
                    className={`h-9 flex-1 rounded-pill bg-danger text-xs font-semibold text-bg active:scale-[0.98] ${focusRing}`}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {!fromGroww && (
                  <button
                    type="button"
                    onClick={() => setSelling(true)}
                    className={`${rowAction} bg-accent text-on-accent hover:brightness-110`}
                  >
                    <HandCoins aria-hidden="true" className="size-3.5" />
                    Sell<span className="sr-only"> {h.name}</span>
                  </button>
                )}
                {/* Groww's holdings are bought in Groww; the rest open the add sheet for this symbol. */}
                {!fromGroww && (
                  <Link
                    href={`/investments?add=${h.kind}&symbol=${encodeURIComponent(h.symbol)}`}
                    scroll={false}
                    className={`${rowAction} bg-surface-2 text-text hover:brightness-110`}
                  >
                    <Plus aria-hidden="true" className="size-3.5" />
                    Buy more<span className="sr-only"> {h.name}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setText('')
                    setError('')
                    setEditing(true)
                  }}
                  className={`${rowAction} bg-surface-2 text-text hover:brightness-110`}
                >
                  <Pencil aria-hidden="true" className="size-3.5" />
                  Price<span className="sr-only"> of {h.name}, update</span>
                </button>
                {ownPrice && (
                  <button type="button" onClick={() => setGrowwPrice(h.id, null)} className={`${rowAction} text-muted hover:text-text`}>
                    Use Groww’s price<span className="sr-only"> for {h.name}</span>
                  </button>
                )}
                {!fromGroww && (
                  <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    className={`${rowAction} ml-auto text-danger hover:bg-danger/10`}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    Remove<span className="sr-only"> {h.name}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

// A plain element, not a component made inside the row, so the input keeps focus while typing.
function priceFormFor({
  id,
  unit,
  usd,
  placeholder,
  text,
  error,
  onText,
  onSave,
  onCancel,
}: {
  id: string
  unit: string
  usd: boolean
  placeholder: string
  text: string
  error: string
  onText(v: string): void
  onSave(e: FormEvent): void
  onCancel(): void
}) {
  return (
    <form onSubmit={onSave} noValidate className="flex flex-col gap-2">
      <label htmlFor={id} className="text-xs font-medium text-muted">
        Today&apos;s price a {unit} ({usd ? '$' : '₹'})
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          value={text}
          onChange={e => onText(e.target.value)}
          inputMode="decimal"
          autoFocus
          placeholder={placeholder}
          className={`min-w-0 flex-1 rounded-pill bg-surface-2 px-4 py-2 text-base text-text tabular-nums ${focusRing}`}
        />
        <button type="submit" className={`rounded-pill bg-accent px-4 text-sm font-semibold text-on-accent ${focusRing}`}>
          Save
        </button>
        <button type="button" onClick={onCancel} className={`rounded-pill bg-surface-2 px-3 text-sm font-medium text-text ${focusRing}`}>
          Cancel
        </button>
      </div>
      <p role="alert" className="text-xs text-danger empty:hidden">
        {error}
      </p>
    </form>
  )
}

const rowAction = `inline-flex h-9 items-center gap-1.5 rounded-pill px-3.5 text-xs font-semibold transition-[background-color,filter,color] ${focusRing}`
const sellField = `w-full rounded-pill bg-surface-2 px-4 py-2 text-base text-text tabular-nums ${focusRing}`

// All of it at the latest price is the default, so a sale is two taps; any part, price or day can be typed in.
function SellForm({ h, onDone }: { h: Holding; onDone: () => void }) {
  const { sellHolding } = useOrby()
  const today = localToday().toISOString().slice(0, 10)
  const id = useId()
  const usd = h.kind === 'us-stock'
  const fmt = usd ? formatUSD : formatINR
  const unit = h.kind === 'mutual-fund' ? 'units' : 'shares'
  const [qty, setQty] = useState(String(h.quantity))
  const [price, setPrice] = useState(String(h.price / 100))
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')
  const quantity = parseQty(qty)
  const parsed = parseRupees(price.replace(/^\$\s*/, ''))
  const proceeds = parsed.ok && quantity > 0 ? Math.round(quantity * parsed.paise) : null
  const all = quantity === h.quantity
  const edit = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value)
    setError('')
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!parsed.ok) return setError(parsed.error)
    const entry = { holdingId: h.id, quantity, price: parsed.paise, date }
    const problem = checkSale([h], entry, today)
    if (problem) return setError(problem)
    sellHolding(entry)
    // Selling all of it takes the row away, so focus goes to the list's heading.
    if (all) document.getElementById('holdings-heading')?.focus()
    else onDone()
  }

  return (
    <form onSubmit={submit} noValidate aria-label={`Sell ${h.name}`} className="sheet-confirm flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor={`${id}-qty`} className="text-xs font-medium text-muted">
              How many {unit}
            </label>
            {!all && (
              <button type="button" onClick={() => setQty(String(h.quantity))} className={`text-xs font-semibold text-accent ${focusRing}`}>
                All
              </button>
            )}
          </div>
          <input
            id={`${id}-qty`}
            value={qty}
            onChange={edit(setQty)}
            inputMode={h.kind === 'mutual-fund' ? 'decimal' : 'numeric'}
            autoComplete="off"
            className={sellField}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor={`${id}-price`} className="text-xs font-medium text-muted">
            Sold at, each ({usd ? '$' : '₹'})
          </label>
          <input id={`${id}-price`} value={price} onChange={edit(setPrice)} inputMode="decimal" autoComplete="off" className={sellField} />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={`${id}-date`} className="text-xs font-medium text-muted">
          Sold on
        </label>
        <input id={`${id}-date`} type="date" max={today} value={date} onChange={edit(setDate)} className={sellField} />
      </div>
      <div aria-live="polite" className="flex items-end justify-between gap-3 rounded-xl bg-surface p-3">
        <span className="text-xs text-muted">
          You get
          <span className="block text-lg font-semibold text-text tabular-nums">{proceeds === null ? '—' : fmt(proceeds)}</span>
        </span>
        {proceeds !== null && (
          <span className="text-right text-xs text-muted">
            <GainLine gain={gainLoss(proceeds, Math.round(quantity * h.buyPrice))} format={fmt} />
            {all
              ? 'moves to Sold'
              : `${qtyFmt.format(Math.max(0, h.quantity - quantity))} ${h.quantity - quantity === 1 ? unit.slice(0, -1) : unit} kept`}
          </span>
        )}
      </div>
      <p role="alert" className="text-xs text-danger empty:hidden">
        {error}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onDone}
          className={`h-10 flex-1 rounded-pill bg-surface-2 text-sm font-semibold text-text ${focusRing}`}
        >
          Cancel
        </button>
        <button
          type="submit"
          className={`h-10 flex-1 rounded-pill bg-accent text-sm font-semibold text-on-accent active:scale-[0.98] ${focusRing}`}
        >
          Sell
        </button>
      </div>
    </form>
  )
}

// One kind's sales, newest first: what each brought in, the gain booked, and where its money went since.
function SoldList({ kind, sales }: { kind: Holding['kind']; sales: Sale[] }) {
  const { undoSale, withdrawSaleCash } = useOrby()
  const [withdrawing, setWithdrawing] = useState(false)
  if (sales.length === 0) return null
  const fmt = kind === 'us-stock' ? formatUSD : formatINR
  const left = sales.reduce((t, s) => t + saleLeft(s), 0)
  const booked = sales.reduce((t, s) => t + saleProceeds(s) - Math.round(s.quantity * s.buyPrice), 0)
  const focusList = () => document.getElementById('holdings-heading')?.focus()

  return (
    <section aria-labelledby="sold-heading" className="flex flex-col gap-3 border-t border-border pt-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="sold-heading" className="text-sm font-semibold text-text">
          Sold
        </h3>
        <span className={`text-xs font-semibold whitespace-nowrap tabular-nums ${toneOf(booked)}`}>
          {signOf(booked)}
          {fmt(Math.abs(booked))} booked
        </span>
      </div>
      {left > 0 &&
        (withdrawing ? (
          <div role="group" aria-labelledby="withdraw-question" className="sheet-confirm rounded-2xl bg-surface-2 p-3.5">
            <p id="withdraw-question" className="text-sm font-semibold text-text">
              Take {fmt(left)} out of investing?
            </p>
            <p className="mt-0.5 text-xs text-muted">It leaves your investments. Add it to an account if it went to your bank.</p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setWithdrawing(false)}
                className={`h-9 flex-1 rounded-pill bg-bg text-xs font-semibold text-text ${focusRing}`}
              >
                Keep
              </button>
              <button
                type="button"
                onClick={() => {
                  withdrawSaleCash(kind)
                  setWithdrawing(false)
                  focusList()
                }}
                className={`h-9 flex-1 rounded-pill bg-text text-xs font-semibold text-bg ${focusRing}`}
              >
                Take out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-2xl bg-accent/10 p-3.5">
            <p className="text-sm text-text">
              <span className="font-semibold tabular-nums">{fmt(left)}</span> from sales, ready to put into other shares.
            </p>
            <div className="flex gap-2">
              <Link
                href={`/investments?add=${kind}&fund=1`}
                scroll={false}
                className={`${rowAction} bg-accent text-on-accent hover:brightness-110`}
              >
                <Plus aria-hidden="true" className="size-3.5" />
                Buy shares with it
              </Link>
              <button
                type="button"
                onClick={() => setWithdrawing(true)}
                className={`${rowAction} bg-surface-2 text-text hover:brightness-110`}
              >
                Take out
              </button>
            </div>
          </div>
        ))}
      <ul className="flex flex-col divide-y divide-border">
        {[...sales].reverse().map(s => {
          const proceeds = saleProceeds(s)
          // Where the money went, one line per place.
          const went = new Map<string, number>()
          for (const u of s.uses) went.set(u.symbol, (went.get(u.symbol) ?? 0) + u.amount)
          return (
            <li key={s.id} className="flex min-w-0 items-start gap-3 py-3">
              <span className="opacity-55">
                <Monogram text={s.symbol} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-text" title={s.name}>
                  {s.name}
                </p>
                <p className="text-xs text-muted tabular-nums">
                  {qtyFmt.format(s.quantity)} at {fmt(s.price)} · {shortDate(s.date)}
                </p>
                {went.size > 0 && (
                  <p className="mt-1 text-xs text-muted">
                    {[...went].map(([sym, amount]) => `${fmt(amount)} ${sym ? `into ${sym}` : 'taken out'}`).join(' · ')}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-col items-end text-right">
                <span className="text-sm font-semibold whitespace-nowrap text-text tabular-nums">{fmt(proceeds)}</span>
                <GainLine gain={gainLoss(proceeds, Math.round(s.quantity * s.buyPrice))} format={fmt} />
                {/* Once its money is used, undoing would leave what it bought unpaid for. */}
                {s.uses.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      undoSale(s.id)
                      focusList()
                    }}
                    className={`mt-1 text-xs font-semibold text-muted underline underline-offset-2 hover:text-text ${focusRing}`}
                  >
                    Undo<span className="sr-only"> sale of {s.name}</span>
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 truncate font-semibold text-text tabular-nums">{children}</dd>
    </div>
  )
}

function FdRow({ f, asOf }: { f: FixedDeposit; asOf: string }) {
  const days = daysToMaturity(f, asOf)
  return (
    <li className="flex min-w-0 items-start gap-3 py-3">
      <Monogram text="FD" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-text" title={`${f.bank} fixed deposit`}>
          {f.bank} fixed deposit
        </p>
        <p className="text-xs text-muted">
          {f.ratePct}% a year · started {fmtDate(f.startDate)}
          {days >= 0 && ` · matures ${fmtDate(f.maturityDate)}`}
        </p>
        {days < 0 ? (
          <p className="text-xs text-muted">Matured on {fmtDate(f.maturityDate)}</p>
        ) : (
          <>
            <p className="text-xs text-muted">{days === 0 ? 'Matures today' : `${days} ${days === 1 ? 'day' : 'days'} to maturity`}</p>
            <p className="text-xs text-muted">Maturity value {formatINR(maturityValue(f))} (estimate, not in the total)</p>
          </>
        )}
      </div>
      <Amount paise={f.principal} className="shrink-0 text-sm font-semibold whitespace-nowrap text-text" />
    </li>
  )
}

// Finance › Fixed deposits: every deposit, the next one to mature, and a way to add one.
export function DepositsScreen() {
  const { state } = useOrby()
  const asOf = localToday().toISOString().slice(0, 10)
  const total = state.fds.reduce((s, f) => s + f.principal, 0)
  const atMaturity = state.fds.filter(f => daysToMaturity(f, asOf) >= 0).reduce((s, f) => s + maturityValue(f), 0)
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <InvestmentQuickAdd />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Fixed deposits</h1>
          <p className="mt-1 text-sm text-muted">
            <Amount paise={total} className="font-semibold text-text" /> deposited · about {formatINR(atMaturity)} at maturity for those
            still running
          </p>
        </div>
        <Link href="/finance/deposits?add=fd" scroll={false} className={`${addPill} bg-text text-bg`}>
          <Plus aria-hidden="true" className="size-4" />
          Add fixed deposit
        </Link>
      </div>
      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <section aria-labelledby="fd-list-heading" className="min-w-0 rounded-card bg-surface p-5 md:p-6">
          <h2 id="fd-list-heading" className="text-lg font-semibold text-text">
            All deposits
          </h2>
          {state.fds.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No fixed deposits yet.</p>
          ) : (
            <ul className="mt-1 flex flex-col divide-y divide-border">
              {[...state.fds]
                .sort((a, b) => a.maturityDate.localeCompare(b.maturityDate))
                .map(f => (
                  <FdRow key={f.id} f={f} asOf={asOf} />
                ))}
            </ul>
          )}
        </section>
        <MaturityNote fds={state.fds} asOf={asOf} />
      </div>
    </div>
  )
}

// Everything the owner's Groww plan lets Orby read, in one card. Hidden until Groww keys are set for this account.
// Parts the plan refuses are simply absent; the one that changes the numbers (no live prices) is said plainly.
function GrowwStatus({ feed, onRefresh }: { feed: GrowwFeed; onRefresh(): void }) {
  if (feed.status === 'off') return null
  const busy = feed.status === 'loading' || (feed.status === 'ok' && feed.refreshing)
  const time = feed.status === 'ok' ? new Date(feed.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : ''
  return (
    <section aria-labelledby="groww-heading" className="flex flex-col gap-4 rounded-3xl bg-surface p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${feed.status === 'error' ? 'bg-red-500' : 'bg-accent'}`} />
        <div className="min-w-0 flex-1">
          <h2 id="groww-heading" className="font-semibold">
            {feed.status === 'loading' ? 'Connecting to Groww…' : feed.status === 'error' ? 'Groww didn’t answer' : 'Groww'}
          </h2>
          <p role="status" className="text-sm text-muted">
            {feed.status === 'ok' && `${feed.holdings.length} ${feed.holdings.length === 1 ? 'stock' : 'stocks'} · updated ${time}`}
            {feed.status === 'error' && feed.message}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={busy}
          aria-label="Refresh from Groww"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-bg text-text transition-opacity disabled:opacity-50"
        >
          <RefreshCw aria-hidden="true" className={`size-4 ${busy ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {feed.status === 'ok' && (
        <>
          {!feed.livePrices && (
            <p className="rounded-2xl bg-bg px-4 py-3 text-sm text-muted">
              Your Groww API plan doesn’t include live prices, so Groww stocks are valued at what you paid for them until you tap Update
              price on a stock.
            </p>
          )}
          {feed.funds && (
            <dl className="grid grid-cols-3 gap-2">
              {(
                [
                  ['Cash', feed.funds.cash],
                  ['To invest', feed.funds.available],
                  ['Margin used', feed.funds.used],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-2xl bg-bg px-3 py-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-1 truncate font-semibold tabular-nums">{formatINR(value)}</dd>
                </div>
              ))}
            </dl>
          )}
          {feed.positions && feed.positions.length > 0 && (
            <GrowwList title="Open positions">
              {feed.positions.map(p => (
                <li key={`${p.symbol}-${p.product}`} className="flex justify-between gap-3">
                  <span className="truncate font-medium">{p.symbol}</span>
                  <span className="shrink-0 text-muted tabular-nums">
                    {p.quantity > 0 ? `${p.quantity} long` : `${-p.quantity} short`} · {p.product}
                  </span>
                </li>
              ))}
            </GrowwList>
          )}
          {feed.orders && feed.orders.length > 0 && (
            <GrowwList title="Today’s orders">
              {feed.orders.map(o => (
                <li key={o.id} className="flex justify-between gap-3">
                  <span className="truncate font-medium">
                    <span className={o.side === 'SELL' ? 'text-red-500' : 'text-accent'}>{o.side === 'SELL' ? 'Sell' : 'Buy'}</span>{' '}
                    {o.symbol}
                  </span>
                  <span className="shrink-0 text-muted tabular-nums">
                    {o.filled}/{o.quantity} · {o.status.replaceAll('_', ' ').toLowerCase()}
                  </span>
                </li>
              ))}
            </GrowwList>
          )}
        </>
      )}
    </section>
  )
}

function GrowwList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-muted">{title}</h3>
      <ul className="flex flex-col gap-2 text-sm">{children}</ul>
    </div>
  )
}
