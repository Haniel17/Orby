import { ImageResponse } from 'next/og'
import { depthAlpha, orbStrands } from '@/lib/orb'

// The Home Screen / install icon: one still moment of Orby's orb (the same shape the app animates, lib/orb.ts) on
// near-black. The orb stays inside the middle 80%, so Android's round and squircle masks never clip it.
export function appIcon(px: number) {
  const c = 50
  const r = 33
  const strokes: { d: string; a: number; hue: number }[] = []
  for (const s of orbStrands(4, 96)) {
    // Each strand is split into front and back halves, so the back of the sphere is dimmer, as in the app.
    const bands: string[][] = [[], [], [], []]
    for (let k = 1; k < s.points.length; k++) {
      const [x0, y0, z0] = s.points[k - 1]
      const [x1, y1, z1] = s.points[k]
      const b = Math.max(0, Math.min(3, Math.floor((((z0 + z1) / 2 + 1) / 2) * 4)))
      bands[b].push(`M${(c + x0 * r).toFixed(2)} ${(c + y0 * r).toFixed(2)}L${(c + x1 * r).toFixed(2)} ${(c + y1 * r).toFixed(2)}`)
    }
    bands.forEach((parts, b) => {
      if (parts.length) strokes.push({ d: parts.join(''), a: depthAlpha(((b + 0.5) / 4) * 2 - 1), hue: s.hue })
    })
  }
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        background: 'radial-gradient(circle at 50% 50%, #0b2a4a 0%, #04101f 38%, #02050b 70%)',
      }}
    >
      <svg viewBox="0 0 100 100" width={px} height={px}>
        {strokes.map((s, i) => (
          <path
            key={`g${i}`}
            d={s.d}
            fill="none"
            stroke={`hsla(${s.hue}, 100%, 62%, ${(s.a * 0.3).toFixed(3)})`}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        ))}
        {strokes.map((s, i) => (
          <path
            key={`c${i}`}
            d={s.d}
            fill="none"
            stroke={`hsla(${s.hue}, 100%, ${Math.round(72 + 18 * s.a)}%, ${s.a.toFixed(3)})`}
            strokeWidth={0.6}
            strokeLinecap="round"
          />
        ))}
      </svg>
    </div>,
    { width: px, height: px },
  )
}
