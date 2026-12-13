import { useId } from 'react'

// Orby's mark: a sphere of four flowing ink ribbons with tapered, hooked ends, and a soft shaded fold beside each one
// so the sphere seems to turn in space. One geometry, used by the logo, the opening animation (opening-splash.tsx) and
// the install icons (app-icon-image.tsx). The sphere is the circle of radius 40 in the middle of a 100×100 box; the
// viewBox below frames just that circle.

export const VIEWBOX = '10 10 80 80'
export const FOLD_SHIFT = 'translate(7 2)' // the fold sits just right of its ribbon, like the underside of a turn

type Pt = [number, number]

// A smooth curve through every point (Catmull–Rom), at t from 0 to 1.
function through(pts: Pt[], t: number): Pt {
  const n = pts.length - 1
  const s = Math.min(n - 1e-9, t * n)
  const i = Math.floor(s)
  const u = s - i
  const p0 = pts[Math.max(0, i - 1)]
  const p1 = pts[i]
  const p2 = pts[i + 1]
  const p3 = pts[Math.min(n, i + 2)]
  const f = (j: 0 | 1) =>
    0.5 *
    (2 * p1[j] +
      (-p0[j] + p2[j]) * u +
      (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u +
      (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * u * u * u)
  return [f(0), f(1)]
}

// A ribbon along the curve: widest in the middle, narrowing to round tips (taper is the tips' share of the width).
function ribbon(pts: Pt[], width: number, taper: number): string {
  const N = 90
  const left: Pt[] = []
  const right: Pt[] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const [x, y] = through(pts, t)
    const [ax, ay] = through(pts, Math.max(0, t - 0.002))
    const [bx, by] = through(pts, Math.min(1, t + 0.002))
    const len = Math.hypot(bx - ax, by - ay) || 1
    const [nx, ny] = [-(by - ay) / len, (bx - ax) / len]
    const half = (width * (taper + (1 - taper) * Math.pow(Math.sin(Math.PI * t), 0.7))) / 2
    left.push([x + nx * half, y + ny * half])
    right.push([x - nx * half, y - ny * half])
  }
  const xy = ([x, y]: Pt) => `${x.toFixed(2)} ${y.toFixed(2)}`
  const r = ((width * taper) / 2).toFixed(2)
  const tip = ([x, y]: Pt) => `M${(x + +r).toFixed(2)} ${y.toFixed(2)}a${r} ${r} 0 1 0 ${-2 * +r} 0a${r} ${r} 0 1 0 ${2 * +r} 0Z`
  return (
    `M${xy(left[0])}` +
    left
      .slice(1)
      .map(p => `L${xy(p)}`)
      .join('') +
    [...right]
      .reverse()
      .map(p => `L${xy(p)}`)
      .join('') +
    'Z' +
    tip(through(pts, 0)) +
    tip(through(pts, 1))
  )
}

// Left to right: a short drop, a ribbon hooking over the top-left and down, one rising to hook over the top-right, and
// one curling round the right side.
export const RIBBONS: string[] = [
  ribbon(
    [
      [19, 48],
      [17, 62],
      [21, 80],
    ],
    13,
    0.8,
  ),
  ribbon(
    [
      [12, 36],
      [23, 20],
      [36, 22],
      [41, 40],
      [38, 58],
      [38, 76],
      [48, 94],
    ],
    20,
    0.4,
  ),
  ribbon(
    [
      [56, 104],
      [60, 84],
      [66, 66],
      [66, 46],
      [64, 28],
      [72, 12],
      [86, 10],
    ],
    19,
    0.4,
  ),
  ribbon(
    [
      [92, 32],
      [90, 52],
      [82, 68],
      [71, 76],
      [62, 78],
    ],
    15,
    0.4,
  ),
]

// The fold's shading: dark at the ribbon's edge, fading into the page. Theme colours, so it works in light and dark.
export function FoldGradient({ id }: { id: string }) {
  return (
    <linearGradient id={id} x1="0" x2="1" y1="0" y2="0.15">
      <stop offset="0" stopColor="var(--mark-fold-1)" />
      <stop offset="0.25" stopColor="var(--mark-fold-2)" />
      <stop offset="0.75" stopColor="var(--bg)" stopOpacity="0" />
    </linearGradient>
  )
}

// Ribbons take the ink colour (text-text), so the mark is black on cream and cream in dark mode.
export function Mark({ size, className = '', label }: { size: number; className?: string; label?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg
      viewBox={VIEWBOX}
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`shrink-0 text-text ${className}`}
    >
      <defs>
        <clipPath id={`c${id}`}>
          <circle cx="50" cy="50" r="40" />
        </clipPath>
        <FoldGradient id={`f${id}`} />
      </defs>
      <g clipPath={`url(#c${id})`}>
        {RIBBONS.map((d, i) => (
          <path key={`f${i}`} d={d} transform={FOLD_SHIFT} fill={`url(#f${id})`} />
        ))}
        {RIBBONS.map((d, i) => (
          <path key={i} d={d} fill="currentColor" />
        ))}
      </g>
    </svg>
  )
}
