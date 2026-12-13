import { ImageResponse } from 'next/og'
import { FOLD_SHIFT, RIBBONS } from '@/components/mark'

// The Home Screen / install icon: Orby's mark (mark.tsx) in cream on ink, as phones round the corners themselves. A
// dark tile with a light mark is what iOS's Dark, Tinted and Clear icon looks are built from (they keep the light
// shapes and drop the background); a light tile turns into a blank slab there. Websites can't swap icons by theme.
// The viewBox leaves a margin, so the sphere stays inside the middle 80% that Android's round and squircle masks keep.
export function appIcon(px: number) {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', background: '#141414' }}>
      <svg viewBox="0 0 100 100" width={px} height={px}>
        <defs>
          <clipPath id="c">
            <circle cx="50" cy="50" r="40" />
          </clipPath>
          <linearGradient id="f" x1="0" x2="1" y1="0" y2="0.15">
            <stop offset="0" stopColor="#8f897d" />
            <stop offset="0.25" stopColor="#4d4941" />
            <stop offset="0.75" stopColor="#141414" stopOpacity="0" />
          </linearGradient>
        </defs>
        <g clipPath="url(#c)">
          {RIBBONS.map((d, i) => (
            <path key={`f${i}`} d={d} transform={FOLD_SHIFT} fill="url(#f)" />
          ))}
          {RIBBONS.map((d, i) => (
            <path key={i} d={d} fill="#f6f1e5" />
          ))}
        </g>
      </svg>
    </div>,
    { width: px, height: px },
  )
}
