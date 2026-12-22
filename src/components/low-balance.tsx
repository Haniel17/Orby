'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Wallet, X } from 'lucide-react'
import { focusRing } from '@/components/plans-screens'
import { spendingAlerts, type Alert } from '@/lib/alerts'
import { localToday } from '@/lib/money'
import { useOrby } from '@/lib/store'

// Drops in at the top of any page the moment an account falls below its minimum. The bell and the morning email carry
// the same alert afterwards, so one that was already low when Orby opened is not announced again here.
export function LowBalance() {
  const { state } = useOrby()
  const low = spendingAlerts(state, localToday()).filter(a => a.kind === 'low')
  const keys = low.map(a => a.key).join(' ')
  const [seen, setSeen] = useState(keys)
  const [shown, setShown] = useState<Alert | null>(null)
  if (keys !== seen) {
    setSeen(keys)
    setShown(low.find(a => !seen.split(' ').includes(a.key)) ?? null)
  }
  useEffect(() => {
    if (!shown) return
    const t = setTimeout(() => setShown(null), 10_000)
    return () => clearTimeout(t)
  }, [shown])

  if (!shown) return null
  return (
    <div
      key={shown.key}
      role="alert"
      className="notice-drop fixed inset-x-4 top-[max(1rem,env(safe-area-inset-top))] z-60 mx-auto flex max-w-md items-center gap-3 rounded-card bg-surface p-3 text-text"
    >
      <span className="notice-ring grid size-11 shrink-0 place-items-center rounded-full bg-pastel-3 text-on-pastel">
        <Wallet aria-hidden="true" className="size-5" />
      </span>
      <Link href={shown.href} onClick={() => setShown(null)} className={`min-w-0 flex-1 rounded-lg ${focusRing}`}>
        <span className="block truncate font-semibold">{shown.title}</span>
        <span className="block text-sm text-muted">{shown.detail}</span>
      </Link>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => setShown(null)}
        className={`grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 ${focusRing}`}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}
