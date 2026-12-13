import { ImageResponse } from 'next/og'
import { ARCS, MOON, MOON_R, RING_WIDTH } from '@/components/mark'

// The Home Screen / install icon: Orby's mark (mark.tsx) full-bleed on ink, as phones round the corners themselves.
// The viewBox leaves a margin, so the moon stays inside the middle 80% that Android's round and squircle masks keep.
export function appIcon(px: number) {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', background: '#141414' }}>
      <svg viewBox="-9 -9 118 118" width={px} height={px}>
        {ARCS.map(a => (
          <path key={a.color} d={a.d} fill="none" stroke={a.color} strokeWidth={RING_WIDTH} strokeLinecap="round" />
        ))}
        <circle cx={MOON.cx} cy={MOON.cy} r={MOON_R} fill="#f6f1e5" />
      </svg>
    </div>,
    { width: px, height: px },
  )
}
