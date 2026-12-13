import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

// The tile set every module shares: a dark progress hero, a titled row of progress tiles, and tappable list rows.

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const pctOf = (done: number, total: number) => (total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0)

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
      className={`relative flex min-w-0 flex-col gap-4 overflow-hidden rounded-card bg-[#1c1d1a] p-5 text-[#f4f1ea] md:p-6 ${focusRing}`}
    >
      {/* Soft hills in place of a photo, so the tile keeps its depth without an image to load. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_85%_10%,rgba(150,170,140,0.35),transparent_60%),radial-gradient(90%_70%_at_30%_120%,rgba(90,110,90,0.45),transparent_65%)]"
      />
      <span className="relative flex items-end justify-between gap-4">
        <span className="flex min-w-0 flex-col">
          <span className="text-sm opacity-80">{label}</span>
          <span className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">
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
        <span className="block h-full rounded-pill bg-[#f4f1ea]" style={{ width: `${pct}%` }} />
      </span>
    </Link>
  )
}

// A section title with an optional "See all" link on the right.
export function TileSection({ id, title, href, children }: { id: string; title: string; href?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold text-text">
          {title}
        </h2>
        {href && (
          <Link
            href={href}
            className={`inline-flex min-h-9 items-center gap-1 rounded-pill px-2 text-sm font-medium text-muted hover:text-text ${focusRing}`}
          >
            See all
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}

// Tiles that scroll sideways on phones and sit in a grid from 768px.
export function TileRow({ children }: { children: ReactNode }) {
  return (
    <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 xl:grid-cols-4">
      {children}
    </ul>
  )
}

// One tile in a TileRow: a status chip, a title, a line under it and a progress bar.
export function ProgressTile({
  href,
  chip,
  chipTone,
  title,
  sub,
  done,
  total,
}: {
  href: string
  chip: string
  chipTone: string
  title: string
  sub: string
  done: number
  total: number
}) {
  const pct = pctOf(done, total)
  return (
    <li className="w-[11.5rem] shrink-0 snap-start md:w-auto">
      <Link
        href={href}
        className={`flex h-full min-w-0 flex-col gap-3 rounded-card bg-surface p-4 transition-colors hover:bg-surface-2 ${focusRing}`}
      >
        <span className="inline-flex items-center gap-1.5 self-start rounded-pill bg-surface-2 px-2.5 py-1 text-xs font-medium text-text">
          <span aria-hidden="true" className={`size-1.5 rounded-full ${chipTone}`} />
          {chip}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-text">{title}</span>
          <span className="truncate text-xs text-muted">{sub}</span>
        </span>
        <span className="mt-auto flex flex-col gap-1.5">
          <span className="text-xs font-medium text-text tabular-nums">{pct}%</span>
          <span aria-hidden="true" className="h-1 overflow-hidden rounded-pill bg-surface-2">
            <span className="block h-full rounded-pill bg-text" style={{ width: `${pct}%` }} />
          </span>
        </span>
      </Link>
    </li>
  )
}

// A list row as a card: an icon in a soft square, a title, "kind · time", and a chevron when it opens something.
export function RowTile({
  Icon,
  title,
  meta,
  tone = 'bg-surface-2',
  onOpen,
  highlight = false,
}: {
  Icon: LucideIcon
  title: string
  meta: string
  tone?: string
  onOpen?: () => void
  highlight?: boolean
}) {
  const body = (
    <>
      <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-2xl text-on-pastel ${tone}`}>
        <Icon className="size-[1.125rem]" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium break-words text-text">{title}</span>
        <span className="text-xs text-muted">{meta}</span>
      </span>
      {onOpen && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />}
    </>
  )
  const cls = `flex min-h-16 w-full min-w-0 items-center gap-3 rounded-card px-3.5 py-3 text-left ${
    highlight ? 'bg-pastel-4/40 ring-1 ring-inset ring-border' : 'bg-surface'
  }`
  return onOpen ? (
    <button type="button" onClick={onOpen} className={`${cls} transition-colors hover:bg-surface-2 ${focusRing}`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}
