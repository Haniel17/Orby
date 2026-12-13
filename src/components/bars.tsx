import { percentShares } from '@/lib/money'

export interface BarItem {
  label: string
  value: number // paise
  colorClass: string // a pastel token class, or bg-muted for "Other"
}

const MAX_BAR_PX = 152

// Vertical bars, scaled so the biggest category fills the chart. Each bar has its percentage and label as text,
// so colour is never the only cue.
export function CategoryBars({ items }: { items: BarItem[] }) {
  const shares = percentShares(items.map(i => i.value))
  const top = Math.max(1, ...shares)
  return (
    <ul className="flex items-end justify-between gap-2.5" aria-label="Spending by category">
      {items.map((item, i) => (
        <li key={item.label} className="flex min-w-0 flex-1 flex-col items-center gap-2">
          <span className="text-xs font-semibold tabular-nums text-text">{shares[i]}%</span>
          <span
            aria-hidden="true"
            className={`w-full max-w-14 rounded-[1.25rem] ${item.colorClass}`}
            style={{ height: Math.max(Math.round((shares[i] / top) * MAX_BAR_PX), 28) }}
          />
          <span className="w-full truncate text-center text-[0.6875rem] leading-tight text-muted">{item.label}</span>
        </li>
      ))}
    </ul>
  )
}
