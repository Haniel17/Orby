import { ImageResponse } from 'next/og'
import { FOLD_SHIFT, RIBBONS } from '@/components/mark'

// The Home Screen / install icon: Orby's mark (mark.tsx) in ink on cream, as phones round the corners themselves.
// The viewBox leaves a margin, so the sphere stays inside the middle 80% that Android's round and squircle masks keep.
export function appIcon(px: number) {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', background: '#f6f1e5' }}>
      <svg viewBox="0 0 100 100" width={px} height={px}>
        <defs>
          <clipPath id="c">
            <circle cx="50" cy="50" r="40" />
          </clipPath>
          <linearGradient id="f" x1="0" x2="1" y1="0" y2="0.15">
            <stop offset="0" stopColor="#5f5a51" />
            <stop offset="0.25" stopColor="#9d978b" />
            <stop offset="0.75" stopColor="#f6f1e5" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g clipPath="url(#c)">
          {RIBBONS.map((d, i) => (
            <path key={`f${i}`} d={d} transform={FOLD_SHIFT} fill="url(#f)" />
          ))}
          {RIBBONS.map((d, i) => (
            <path key={i} d={d} fill="#141414" />
          ))}
        </g>
      </svg>
    </div>,
    { width: px, height: px },
  )
}
