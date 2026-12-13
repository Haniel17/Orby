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

// Plain SVG, no chart library. Axis labels, the legend and a screen-reader table are HTML so text
// stays readable when the SVG stretches to the card width.
// yDomain 'zero' starts the axis at 0 (default). 'auto' fits the data with 10% padding, for series that
// sit far above zero. Non-finite values are skipped rather than drawn.
export function LineChart({
  series,
  ariaLabel,
  formatY = String,
  yDomain = 'zero',
}: {
  series: LineSeries[]
  ariaLabel: string
  formatY?: (y: number) => string
  yDomain?: 'zero' | 'auto'
}) {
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
  const px = (i: number) =>
    n <= 1 ? 0 : timed ? ((longest[Math.min(i, n - 1)].t! - t0) / span) * W : (i / (n - 1)) * W
  const py = (y: number) => H - ((y - lo) / (hi - lo)) * H
  // Non-finite points are skipped, so the line bridges over them rather than breaking.
  const pathFor = (s: LineSeries) => {
    let d = ''
    s.points.forEach((p, i) => {
      if (!Number.isFinite(p.y)) return
      d += `${d === '' ? 'M' : ' L'}${px(i).toFixed(2)} ${py(p.y).toFixed(2)}`
    })
    return d
  }

  // The middle axis label sits under the chart's horizontal middle.
  const midIndex = timed
    ? longest.reduce((best, p, i) => (Math.abs(p.t! - (t0 + span / 2)) < Math.abs(longest[best].t! - (t0 + span / 2)) ? i : best), 0)
    : Math.floor((n - 1) / 2)
  const firstIndex = (s: LineSeries) => s.points.findIndex(p => Number.isFinite(p.y))
  const lastIndex = (s: LineSeries) => s.points.findLastIndex(p => Number.isFinite(p.y))

  return (
    <figure className="min-w-0">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-40 w-full overflow-visible"
      >
        {[H / 3, (2 * H) / 3].map(y => (
          <line key={y} x1="0" x2={W} y1={y} y2={y} className="stroke-border" strokeWidth="1" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
        ))}
        <line x1="0" x2={W} y1={H} y2={H} className="stroke-border" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        {/* A soft fill under the first (primary) series gives the chart a body without a second colour. */}
        {series[0] && firstIndex(series[0]) >= 0 && (
          <path
            d={`${pathFor(series[0])} L${px(lastIndex(series[0])).toFixed(2)} ${H} L${px(firstIndex(series[0])).toFixed(2)} ${H} Z`}
            fill="currentColor"
            fillOpacity="0.14"
            stroke="none"
            className={series[0].colorClass}
          />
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
      <figcaption className="mt-2 flex items-center justify-between gap-2 text-xs text-muted">
        <span>{longest[0]?.x}</span>
        <span>{longest[midIndex]?.x}</span>
        <span>{longest[n - 1]?.x}</span>
      </figcaption>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-text">
        {series.map(s => (
          <li key={s.label} className={`flex items-center gap-2 ${s.colorClass}`}>
            <span aria-hidden="true" className="size-2.5 rounded-full bg-current" />
            <span>{s.label}</span>
          </li>
        ))}
      </ul>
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
