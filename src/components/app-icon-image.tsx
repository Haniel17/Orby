import { ImageResponse } from 'next/og'
import { orbPaths } from '@/lib/orb'

// The Home Screen / install icon: one still moment of Orby's orb (the same shape the app animates, lib/orb.ts) on
// near-black. The orb stays inside the middle 80%, so Android's round and squircle masks never clip it.
export function appIcon(px: number) {
  const strokes = orbPaths(4, 96, 33)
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
