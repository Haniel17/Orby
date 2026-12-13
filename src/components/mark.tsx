// Orby's mark: an ink tile holding an "O" made of three pastel arcs (the card colours: yellow, pink, blue) for money,
// plans and tasks coming together, and a small moon in orbit. One geometry, used by the logo, the opening animation
// (opening-splash.tsx) and the install icons (app-icon-image.tsx). Everything sits on a 100×100 box.

const RING_R = 22
export const RING_WIDTH = 10
const ORBIT_R = 37
export const MOON_R = 5
export const MOON_AT = 45 // degrees clockwise from the top, where the moon rests

// A point on a circle round the centre, at an angle measured clockwise from the top.
const at = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180
  return [50 + r * Math.sin(a), 50 - r * Math.cos(a)].map(n => +n.toFixed(2))
}
// Arcs under 180°, so the small-arc flag is always 0.
const arc = (from: number, to: number) => {
  const [x0, y0] = at(RING_R, from)
  const [x1, y1] = at(RING_R, to)
  return `M${x0} ${y0}A${RING_R} ${RING_R} 0 0 1 ${x1} ${y1}`
}

// Centred at 60°, 180° and 300°; round caps leave an even gap between each.
export const ARCS = [
  { d: arc(21, 99), color: '#f5d773' },
  { d: arc(141, 219), color: '#f3bddb' },
  { d: arc(261, 339), color: '#b4cbec' },
]
export const MOON = (() => {
  const [cx, cy] = at(ORBIT_R, MOON_AT)
  return { cx, cy }
})()

// The tile stays dark in every theme (--mark-tile, themes.css) so the pastels always glow on it; the moon is always cream.
export function Mark({ size, className = '', label }: { size: number; className?: string; label?: string }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`shrink-0 ${className}`}
    >
      <rect width="100" height="100" rx="27" fill="var(--mark-tile)" />
      {ARCS.map(a => (
        <path key={a.color} d={a.d} fill="none" stroke={a.color} strokeWidth={RING_WIDTH} strokeLinecap="round" />
      ))}
      <circle cx={MOON.cx} cy={MOON.cy} r={MOON_R} fill="#f6f1e5" />
    </svg>
  )
}
