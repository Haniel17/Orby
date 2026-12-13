'use client'

import { useOrby } from '@/lib/store'

// Shown on every page inside the gate. It mounts only while a write has failed, so each new failure is announced once.
export function SaveStatus() {
  const { saveError, syncError, replaced, dismissReplaced } = useOrby()
  if (replaced)
    return (
      <div role="alert" className="mb-6 flex items-start gap-3 rounded-card bg-surface-2 p-4 text-sm">
        <p className="flex-1">
          This was changed on another device, so Orby now shows the newest version. Your last change here wasn&rsquo;t applied; please make
          it again.
        </p>
        <button type="button" onClick={dismissReplaced} className="shrink-0 font-semibold underline underline-offset-4">
          OK
        </button>
      </div>
    )
  if (!saveError && syncError)
    return (
      <p role="alert" className="mb-6 rounded-card bg-surface-2 p-4 text-sm text-warning">
        Your latest change is saved on this device but not yet in your account. Orby will keep trying.
      </p>
    )
  if (!saveError) return null
  return (
    <p role="alert" className="mb-6 rounded-card bg-surface-2 p-4 text-sm text-warning">
      Changes could not be saved on this device, so they last only for this visit. Free up some storage, then try again.
    </p>
  )
}
