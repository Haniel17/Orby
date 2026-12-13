import { ImageResponse } from 'next/og'

// The Home Screen / install icon: Orby's mark (the same shapes as the logo in nav.tsx) on cream. The mark fills
// about 60% of the square, so Android's round and squircle masks never clip it.
export function appIcon(px: number) {
  const mark = Math.round(px * 0.6)
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f6f1e5' }}>
      <svg viewBox="0 0 48 48" width={mark} height={mark}>
        <circle cx="24" cy="24" r="18" fill="none" stroke="#141414" strokeWidth="3" />
        <circle cx="24" cy="24" r="7" fill="#141414" />
        <circle cx="37" cy="11" r="5" fill="#f3bddb" stroke="#141414" strokeWidth="2.5" />
      </svg>
    </div>,
    { width: px, height: px },
  )
}
