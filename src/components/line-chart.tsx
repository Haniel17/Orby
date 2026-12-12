export interface LinePoint {
  x: string
  y: number
}

export interface LineSeries {
  label: string
  points: LinePoint[]
  colorClass: string // a text colour class; the line uses currentColor
}

const W = 320
const H = 120

// Plain SVG, no chart library. Axis labels, the legend and a screen-reader table are HTML so text
// stays readable when the SVG stretches to the card width.
export function LineChart({
  series,
  ariaLabel,
  formatY = String,
}: {
  series: LineSeries[]
  ariaLabel: string
  formatY?: (y: number) => string
}) {
  const longest = series.reduce<LinePoint[]>((a, s) => (s.points.length > a.length ? s.points : a), [])
  const n = longest.length
  const top = Math.max(1, ...series.flatMap(s => s.points.map(p => p.y)))
  const px = (i: number) => (n <= 1 ? 0 : (i / (n - 1)) * W)
  const py = (y: number) => H - (y / top) * H
  const pathFor = (s: LineSeries) =>
    s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${px(i).toFixed(2)} ${py(p.y).toFixed(2)}`).join(' ')

  return (
    <figure className="min-w-0">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-36 w-full overflow-visible"
      >
        <line x1="0" x2={W} y1={H} y2={H} className="stroke-border" strokeWidth="1" vectorEffect="non-scaling-stroke" />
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
        <span>{longest[Math.floor((n - 1) / 2)]?.x}</span>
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
