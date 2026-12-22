import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

// The dark progress hero on Tasks.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const pctOf = (done: number, total: number) => (total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0)

// "This week 3 / 5 tasks done", with a bar and a way in. Always dark, in both themes.
export function HeroTile({
  label,
  done,
  total,
  unit,
  href,
  action,
}: {
  label: string
  done: number
  total: number
  unit: string
  href: string
  action: string
}) {
  const pct = pctOf(done, total)
  return (
    <Link
      href={href}
      className={`relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-card bg-hero p-5 text-on-hero md:p-6 ${focusRing}`}
    >
      {/* Soft hills in place of a photo, so the tile keeps its depth without an image to load. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_85%_10%,rgba(150,170,140,0.35),transparent_60%),radial-gradient(90%_70%_at_30%_120%,rgba(90,110,90,0.45),transparent_65%)]"
      />
      <span className="relative flex items-end justify-between gap-4">
        <span className="flex min-w-0 flex-col">
          <span className="text-sm opacity-80">{label}</span>
          <span className="mt-1 text-4xl font-semibold tracking-tight">
            {done}
            <span className="text-2xl font-normal opacity-70"> / {total}</span>
          </span>
          <span className="text-sm opacity-80">{unit}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium opacity-90">
          {action}
          <ChevronRight aria-hidden="true" className="size-4" />
        </span>
      </span>
      <span
        role="progressbar"
        aria-label={`${label}: ${done} of ${total} ${unit}`}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative h-1.5 overflow-hidden rounded-pill bg-white/20"
      >
        <span className="tile-grow-x block h-full rounded-pill bg-on-hero" style={{ width: `${pct}%` }} />
      </span>
    </Link>
  )
}
