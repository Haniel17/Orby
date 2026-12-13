'use client'

import { useState } from 'react'
import { LineChart, type LinePoint } from '@/components/line-chart'
import { Amount } from '@/components/money'
import { formatINR, formatUSD, holdingValue, localToday, maturityValue, percentShares } from '@/lib/money'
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
  type TabId,
} from '@/lib/portfolio'
import { useOrby } from '@/lib/store'
import type { FixedDeposit, Holding } from '@/lib/types'

const TABS: { value: TabId; label: string; empty: string }[] = [
  { value: 'all', label: 'All', empty: 'No investments yet.' },
  { value: 'in-stock', label: 'Indian stocks', empty: 'No Indian stocks yet.' },
  { value: 'us-stock', label: 'US stocks', empty: 'No US stocks yet.' },
  { value: 'mutual-fund', label: 'Mutual funds', empty: 'No mutual funds yet.' },
  { value: 'fd', label: 'Fixed deposits', empty: 'No fixed deposits yet.' },
]

const TYPE_LABEL: Record<AssetType, string> = {
  'in-stock': 'Indian stocks',
  'us-stock': 'US stocks',
  'mutual-fund': 'Mutual funds',
  fd: 'Fixed deposits',
}

const TYPE_DOT: Record<AssetType, string> = {
  'in-stock': 'bg-pastel-1',
  'us-stock': 'bg-pastel-2',
  'mutual-fund': 'bg-pastel-3',
  fd: 'bg-pastel-4',
}

const RANGE_NAME: Record<Range, string> = { '1M': 'last month', '3M': 'last 3 months', '1Y': 'last year', ALL: 'all time' }

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const shortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 })
const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`))
const shortDate = (iso: string) => shortFmt.format(new Date(`${iso}T00:00:00Z`))
const rupeesPerUsd = (rate: number) => formatINR(Math.round(rate * 100))

const chip = (active: boolean) =>
  `rounded-pill px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
    active ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'
  }`

export function InvestmentsScreen() {
  const { state } = useOrby()
  const [tab, setTab] = useState<TabId>('all')
  const [range, setRange] = useState<Range>('ALL')
  const asOf = localToday().toISOString().slice(0, 10)
  const usdInr = state.usdInr.rate
  const summary = summarize({ holdings: state.holdings, fds: state.fds, usdInr })
  const priceDate = state.holdings.reduce((latest, h) => (h.priceDate > latest ? h.priceDate : latest), '')
  const series = chartSeries({ holdings: state.holdings, fds: state.fds, usdInr, asOf, tab })

  return (
    <div className="grid gap-4 md:gap-6 lg:grid-cols-2 lg:items-start">
      <h1 className="sr-only">Investments</h1>
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <section aria-labelledby="total-heading" className="min-w-0 rounded-card bg-surface p-5">
          <h2 id="total-heading" className="text-sm font-medium text-muted">
            Total value
          </h2>
          <Amount paise={summary.value} className="mt-1 block text-3xl font-bold whitespace-nowrap text-text" />
          <p className="mt-3 text-sm text-muted">Gain on stocks and funds</p>
          <GainLine gain={summary.gain} format={formatINR} />
          <p className="mt-3 text-xs text-muted">
            {priceDate ? `Prices as of ${fmtDate(priceDate)}. ` : ''}1 USD = {rupeesPerUsd(usdInr)} as of {fmtDate(state.usdInr.date)}.
            Fixed deposits counted at principal.
          </p>
        </section>
        <ChartCard tab={tab} series={series} range={range} onRange={setRange} asOf={asOf} />
      </div>
      <div className="flex min-w-0 flex-col gap-4 md:gap-6">
        <HoldingsCard tab={tab} onTab={setTab} holdings={state.holdings} fds={state.fds} usdInr={usdInr} asOf={asOf} summary={summary} />
        <section aria-labelledby="allocation-heading" className="min-w-0 rounded-card bg-surface p-5">
          <h2 id="allocation-heading" className="text-lg font-semibold text-text">
            Allocation
          </h2>
          <AllocationList summary={summary} />
        </section>
        <ContributorsCard holdings={state.holdings} usdInr={usdInr} />
      </div>
    </div>
  )
}

function GainLine({ gain, format }: { gain: Gain; format: (minor: number) => string }) {
  // The sign and percentage are text, so colour is never the only cue.
  const sign = gain.amount > 0 ? '+' : gain.amount < 0 ? '−' : ''
  const tone = gain.amount > 0 ? 'text-success' : gain.amount < 0 ? 'text-danger' : 'text-muted'
  const pct = gain.pct === null ? '' : ` (${sign}${Math.abs(gain.pct).toFixed(1)}%)`
  return (
    <p className={`mt-1 text-sm font-semibold tabular-nums ${tone}`}>
      {sign}
      {format(Math.abs(gain.amount))}
      {pct}
    </p>
  )
}

const STEP_GAP_MS = 2 * 86_400_000

function ChartCard({
  tab,
  series,
  range,
  onRange,
  asOf,
}: {
  tab: TabId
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
  const what = tab === 'all' ? 'Total value' : TABS.find(t => t.value === tab)?.label ?? 'Value'
  return (
    <section aria-labelledby="chart-heading" className="flex min-w-0 flex-col gap-4 rounded-card bg-surface p-5">
      <h2 id="chart-heading" className="text-lg font-semibold text-text">
        Value over time
      </h2>
      <div role="group" aria-label="Chart range" className="flex flex-wrap gap-2">
        {RANGES.map(r => (
          <button key={r} type="button" aria-pressed={range === r} onClick={() => onRange(r)} className={chip(range === r)}>
            {r === 'ALL' ? 'All' : r}
          </button>
        ))}
      </div>
      {points.length >= 2 ? (
        <LineChart
          series={[{ label: what, points, colorClass: 'text-accent' }]}
          ariaLabel={`${what}, ${RANGE_NAME[range]}`}
          formatY={y => formatINR(y)}
          yDomain="auto"
        />
      ) : (
        <p className="text-sm text-muted">Not enough history for this range yet.</p>
      )}
    </section>
  )
}

function HoldingsCard({
  tab,
  onTab,
  holdings,
  fds,
  usdInr,
  asOf,
  summary,
}: {
  tab: TabId
  onTab: (t: TabId) => void
  holdings: Holding[]
  fds: FixedDeposit[]
  usdInr: number
  asOf: string
  summary: PortfolioSummary
}) {
  const current = TABS.find(t => t.value === tab) ?? TABS[0]
  const shownHoldings = holdings.filter(h => tab === 'all' || h.kind === tab)
  const shownFds = tab === 'all' || tab === 'fd' ? fds : []
  const tabValue = tab === 'all' ? summary.value : summary.byType[tab].value
  const empty = shownHoldings.length === 0 && shownFds.length === 0

  return (
    <section aria-labelledby="holdings-heading" className="flex min-w-0 flex-col gap-5 rounded-card bg-surface p-5">
      <h2 id="holdings-heading" className="text-lg font-semibold text-text">
        Holdings
      </h2>
      <div role="group" aria-label="Investment type" className="flex flex-wrap gap-2">
        {TABS.map(t => (
          <button key={t.value} type="button" aria-pressed={tab === t.value} onClick={() => onTab(t.value)} className={chip(tab === t.value)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <p className="text-sm text-muted">Total</p>
        <Amount paise={tabValue} className="whitespace-nowrap font-semibold text-text" />
      </div>
      {tab === 'us-stock' && (
        <p className="text-xs text-muted">US stocks are shown in dollars, with rupees beside them at 1 USD = {rupeesPerUsd(usdInr)}.</p>
      )}
      {empty ? (
        <p className="py-6 text-center text-sm text-muted">{current.empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {shownHoldings.map(h => (
            <HoldingRow key={h.id} h={h} usdInr={usdInr} />
          ))}
          {shownFds.map(f => (
            <FdRow key={f.id} f={f} asOf={asOf} />
          ))}
        </ul>
      )}
    </section>
  )
}

function HoldingRow({ h, usdInr }: { h: Holding; usdInr: number }) {
  const usd = h.kind === 'us-stock'
  const fmt = usd ? formatUSD : formatINR
  const native = holdingValue(h)
  const inr = holdingInr(h, usdInr).value
  const unit = h.kind === 'mutual-fund' ? 'units' : 'shares'
  const detail = `${qtyFmt.format(h.quantity)} ${unit} · Invested ${fmt(costOf(h))}`
  return (
    <li className="flex min-w-0 items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="truncate font-medium text-text" title={h.name}>
          {h.name}
        </p>
        <p className="text-sm text-muted">{detail}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end text-right">
        {usd ? (
          <Amount cents={native} className="font-semibold whitespace-nowrap text-text" />
        ) : (
          <Amount paise={native} className="font-semibold whitespace-nowrap text-text" />
        )}
        {usd && <span className="text-sm text-muted tabular-nums whitespace-nowrap">≈ {formatINR(inr)}</span>}
        <GainLine gain={gainLoss(native, costOf(h))} format={fmt} />
      </div>
    </li>
  )
}

function FdRow({ f, asOf }: { f: FixedDeposit; asOf: string }) {
  const days = daysToMaturity(f, asOf)
  return (
    <li className="flex min-w-0 items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="truncate font-medium text-text" title={`${f.bank} fixed deposit`}>
          {f.bank} fixed deposit
        </p>
        <p className="text-sm text-muted">
          {f.ratePct}% a year · started {fmtDate(f.startDate)}
          {days >= 0 && ` · matures ${fmtDate(f.maturityDate)}`}
        </p>
        {days < 0 ? (
          <p className="text-sm text-muted">Matured on {fmtDate(f.maturityDate)}</p>
        ) : (
          <>
            <p className="text-sm text-muted">{days === 0 ? 'Matures today' : `${days} ${days === 1 ? 'day' : 'days'} to maturity`}</p>
            <p className="text-xs text-muted">Maturity value {formatINR(maturityValue(f))} (estimate, not in the total)</p>
          </>
        )}
      </div>
      <Amount paise={f.principal} className="shrink-0 font-semibold whitespace-nowrap text-text" />
    </li>
  )
}

function AllocationList({ summary }: { summary: PortfolioSummary }) {
  const shares = percentShares(ASSET_TYPES.map(t => summary.byType[t].value))
  return (
    <>
      <ul className="mt-4 flex flex-col gap-3">
        {ASSET_TYPES.map((t, i) => (
          <li key={t} className="flex items-center gap-3 text-sm">
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${TYPE_DOT[t]}`} />
            <span className="min-w-0 flex-1 truncate text-text" title={TYPE_LABEL[t]}>
              {TYPE_LABEL[t]}
            </span>
            <Amount paise={summary.byType[t].value} className="whitespace-nowrap text-text" />
            <span className="w-12 shrink-0 text-right tabular-nums text-muted">{shares[i]}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-muted">Shares of total value. Fixed deposits are at principal.</p>
    </>
  )
}

function ContributorsCard({ holdings, usdInr }: { holdings: Holding[]; usdInr: number }) {
  const top = topContributors(contributions(holdings, usdInr), 5)
  const biggest = Math.max(1, ...top.map(c => Math.abs(c.gain.amount)))
  return (
    <section aria-labelledby="contributors-heading" className="min-w-0 rounded-card bg-surface p-5">
      <h2 id="contributors-heading" className="text-lg font-semibold text-text">
        Top contributors
      </h2>
      <p className="mt-1 text-xs text-muted">Gain or loss in rupees, largest first.</p>
      {top.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No stocks or funds yet.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {top.map(c => {
            const { amount, pct } = c.gain
            const sign = amount > 0 ? '+' : amount < 0 ? '−' : ''
            const tone = amount > 0 ? 'text-success' : amount < 0 ? 'text-danger' : 'text-muted'
            const fill = amount > 0 ? 'bg-success' : amount < 0 ? 'bg-danger' : 'bg-muted'
            const pctText = pct === null ? '' : ` (${sign}${Math.abs(pct).toFixed(1)}%)`
            return (
              <li key={c.id} className="min-w-0">
                <div className="flex min-w-0 items-baseline justify-between gap-3">
                  <p className="min-w-0 truncate text-text" title={c.name}>
                    {c.name}
                  </p>
                  <p className={`shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums ${tone}`}>
                    {sign}
                    {formatINR(Math.abs(amount))}
                    {pctText}
                  </p>
                </div>
                <div className="mt-1.5 h-2 rounded-pill bg-surface-2">
                  <span aria-hidden="true" className={`block h-full rounded-pill ${fill}`} style={{ width: `${(Math.abs(amount) / biggest) * 100}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
