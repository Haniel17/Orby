import { percentShares } from '@/lib/money'

export interface BarItem {
  label: string
  value: number // paise
  colorClass: string // a pastel token class, or bg-muted for "Other"
}

const MAX_BAR_PX = 160

// Vertical bars. Each bar has its percentage and label as text, so colour is never the only cue.
export function CategoryBars({ items }: { items: BarItem[] }) {
  const shares = percentShares(items.map(i => i.value))
  return (
    <ul className="flex h-56 items-end justify-around gap-3" aria-label="Spending by category">
      {items.map((item, i) => (
        <li key={item.label} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2">
          <span className="text-sm font-semibold tabular-nums text-text">{shares[i]}%</span>
          <span
            aria-hidden="true"
            className={`w-full max-w-12 rounded-t-2xl rounded-b-md ${item.colorClass}`}
            style={{ height: Math.max(shares[i], 2) * (MAX_BAR_PX / 100) }}
          />
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${item.colorClass}`} />
            <span className="truncate">{item.label}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
