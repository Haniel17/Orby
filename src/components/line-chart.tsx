import { useId } from 'react'

export interface LinePoint {
  x: string
  y: number
  t?: number // optional time (ms); when every point of the longest series has one, x spacing follows time
}

export interface LineSeries {
  label: string
  points: LinePoint[]
  colorClass: string // a text colour class; the line uses currentColor
}

const W = 320
const H = 120

// Axis range. 'zero' is 0 up to the largest value; 'auto' fits min..max with 10% padding. Non-finite values are ignored.
export function yBounds(values: number[], domain: 'zero' | 'auto'): [number, number] {
  const ys = values.filter(Number.isFinite)
  if (domain === 'zero') return [0, Math.max(1, ...ys)]
  if (ys.length === 0) return [0, 1]
  const min = Math.min(...ys)
  const max = Math.max(...ys)
  const pad = max > min ? (max - min) * 0.1 : Math.max(Math.abs(max) * 0.1, 1)
  return [min - pad, max + pad]
}

// Monotone cubic (Fritsch–Carlson): a smooth curve that never overshoots the data, so a running total never dips.
// Points must be in x order.
export function smoothPath(pts: [number, number][]): string {
  const f = (v: number) => v.toFixed(2)
  const n = pts.length
  if (n < 3) return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${f(x)} ${f(y)}`).join(' ')
  const dx: number[] = []
  const slope: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0]
    slope[i] = dx[i] === 0 ? 0 : (pts[i + 1][1] - pts[i][1]) / dx[i]
  }
  const m: number[] = [slope[0]]
  for (let i = 1; i < n - 1; i++) m[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2
  m[n - 1] = slope[n - 2]
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    const a = m[i] / slope[i]
    const b = m[i + 1] / slope[i]
    const h = a * a + b * b
    if (h > 9) {
      const t = 3 / Math.sqrt(h)
      m[i] = t * a * slope[i]
      m[i + 1] = t * b * slope[i]
    }
  }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const h = dx[i] / 3
    d += ` C${f(x0 + h)} ${f(y0 + m[i] * h)} ${f(x1 - h)} ${f(y1 - m[i + 1] * h)} ${f(x1)} ${f(y1)}`
  }
  return d
}

// Plain SVG, no chart library. Axis labels, the legend and a screen-reader table are HTML so text
// stays readable when the SVG stretches to the card width.
// yDomain 'zero' starts the axis at 0 (default). 'auto' fits the data with 10% padding, for series that
// sit far above zero. Non-finite values are skipped rather than drawn.
export function LineChart({
  series,
  ariaLabel,
  formatY = String,
  yDomain = 'zero',
  smooth = false,
  marker = false,
  tall = false,
  legend = true,
}: {
  series: LineSeries[]
  ariaLabel: string
  formatY?: (y: number) => string
  yDomain?: 'zero' | 'auto'
  // Curved lines; leave off for data with real steps, which a curve would soften.
  smooth?: boolean
  // A dot and a value bubble on the first series' latest point, with its axis label highlighted.
  marker?: boolean
  // A taller plot, for a chart that leads its page.
  tall?: boolean
  // The colour key; a single, already-titled series can do without it.
  legend?: boolean
}) {
  const fillId = `fill${useId().replace(/:/g, '')}`
  const longest = series.reduce<LinePoint[]>((a, s) => (s.points.length > a.length ? s.points : a), [])
  const n = longest.length
  const [lo, hi] = yBounds(
    series.flatMap(s => s.points.map(p => p.y)),
    yDomain,
  )
  // Time spacing keeps an early, sparse point from sitting next to daily data as if it were the day before.
  const timed = n > 1 && longest.every(p => p.t !== undefined) && longest[n - 1].t! > longest[0].t!
  const t0 = timed ? longest[0].t! : 0
  const span = timed ? longest[n - 1].t! - t0 : 1
  const px = (i: number) => (n <= 1 ? 0 : timed ? ((longest[Math.min(i, n - 1)].t! - t0) / span) * W : (i / (n - 1)) * W)
  const py = (y: number) => H - ((y - lo) / (hi - lo)) * H
  // Non-finite points are skipped, so the line bridges over them rather than breaking.
  const pathFor = (s: LineSeries) => {
    const pts = s.points.flatMap((p, i): [number, number][] => (Number.isFinite(p.y) ? [[px(i), py(p.y)]] : []))
    return smooth ? smoothPath(pts) : pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
  }

  // The middle axis label sits under the chart's horizontal middle.
  const midIndex = timed
    ? longest.reduce((best, p, i) => (Math.abs(p.t! - (t0 + span / 2)) < Math.abs(longest[best].t! - (t0 + span / 2)) ? i : best), 0)
    : Math.floor((n - 1) / 2)
  const firstIndex = (s: LineSeries) => s.points.findIndex(p => Number.isFinite(p.y))
  const lastIndex = (s: LineSeries) => s.points.findLastIndex(p => Number.isFinite(p.y))
  const markAt = marker && series[0] ? lastIndex(series[0]) : -1
  const markX = markAt >= 0 ? (px(markAt) / W) * 100 : 0
  const markY = markAt >= 0 ? (py(series[0].points[markAt].y) / H) * 100 : 0
  // Keep the bubble inside the chart near either edge.
  const bubbleShift = markX > 75 ? '-100%' : markX < 25 ? '0%' : '-50%'

  return (
    <figure className="min-w-0">
      <div className="relative">
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className={`${tall ? 'h-56 lg:h-[24rem]' : 'h-40'} w-full overflow-visible`}
        >
          {[H / 3, (2 * H) / 3].map(y => (
            <line
              key={y}
              x1="0"
              x2={W}
              y1={y}
              y2={y}
              className="stroke-border"
              strokeWidth="1"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <line x1="0" x2={W} y1={H} y2={H} className="stroke-border" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          {/* A fill under the first (primary) series that fades to nothing at the baseline gives the chart a body
              without a second colour. */}
          {series[0] && firstIndex(series[0]) >= 0 && (
            <g className={series[0].colorClass}>
              <defs>
                <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity="0.28" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d={`${pathFor(series[0])} L${px(lastIndex(series[0])).toFixed(2)} ${H} L${px(firstIndex(series[0])).toFixed(2)} ${H} Z`}
                fill={`url(#${fillId})`}
                stroke="none"
              />
            </g>
          )}
          {series.map(s => (
            <path
              key={s.label}
              d={pathFor(s)}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className={s.colorClass}
            />
          ))}
        </svg>
        {markAt >= 0 && (
          <div aria-hidden="true" className={series[0].colorClass}>
            <span
              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-current"
              style={{ left: `${markX}%`, top: `${markY}%` }}
            />
            <span
              className="absolute rounded-pill bg-text px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-bg tabular-nums"
              style={{
                left: `${markX}%`,
                top: `${markY}%`,
                transform: `translate(${bubbleShift}, calc(-100% - 10px))`,
              }}
            >
              {formatY(series[0].points[markAt].y)}
            </span>
          </div>
        )}
      </div>
      <figcaption className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        <span>{longest[0]?.x}</span>
        <span>{longest[midIndex]?.x}</span>
        <span className={marker ? 'rounded-pill bg-surface-2 px-2 py-0.5 font-medium text-text' : ''}>{longest[n - 1]?.x}</span>
      </figcaption>
      {legend && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-text">
          {series.map(s => (
            <li key={s.label} className={`flex items-center gap-2 ${s.colorClass}`}>
              <span aria-hidden="true" className="size-2.5 rounded-full bg-current" />
              <span>{s.label}</span>
            </li>
          ))}
        </ul>
      )}
      {/* sr-only on a wrapper: overflow:hidden is ignored on a table itself, so a wide table would widen the page. */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <thead>
            <tr>
              <th scope="col">Point</th>
              {series.map(s => (
                <th key={s.label} scope="col">
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: n }, (_, i) => (
              <tr key={i}>
                <th scope="row">{longest[i]?.x}</th>
                {series.map(s => (
                  <td key={s.label}>{s.points[i] ? formatY(s.points[i].y) : 'no value'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
