'use client'

import { useOrby } from '@/lib/store'

// Names the kept copy only when one was actually written, so the notice never promises a backup that is not there.
export function recoveryMessage(copyKept: boolean): string {
  const base = "We couldn't read your saved data, so sample data is shown."
  return copyKept ? `${base} A copy was kept on this device.` : base
}

// Shown after saved data could not be read and sample data took its place. Dismissing hides it for this visit only.
export function RecoveryNotice() {
  const { recovered, recoveredCopyKept, dismissRecovered } = useOrby()
  if (!recovered) return null
  return (
    <div role="status" className="mb-6 flex items-center justify-between gap-4 rounded-card bg-surface-2 p-4 text-sm text-text">
      <p>{recoveryMessage(recoveredCopyKept)}</p>
      <button
        type="button"
        onClick={dismissRecovered}
        className="shrink-0 rounded-pill bg-surface px-4 py-2 text-sm font-semibold text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Dismiss
      </button>
    </div>
  )
}
