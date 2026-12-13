'use client'

import { useOrby } from '@/lib/store'

// Shown on every page inside the gate. It mounts only while a write has failed, so each new failure is announced once.
export function SaveStatus() {
  const { saveError, syncError } = useOrby()
  if (!saveError && syncError)
    return (
      <p role="alert" className="mb-6 rounded-card bg-surface-2 p-4 text-sm text-warning">
        Your latest change is saved on this device but not yet in your account. It will go up with your next change.
      </p>
    )
  if (!saveError) return null
  return (
    <p role="alert" className="mb-6 rounded-card bg-surface-2 p-4 text-sm text-warning">
      Changes could not be saved on this device, so they last only for this visit. Free up some storage, then try again.
    </p>
  )
}
