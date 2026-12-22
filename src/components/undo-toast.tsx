'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { focusRing } from '@/components/plans-screens'

type Toast = { id: number; text: string; undo?: () => void }

// Says what just happened and offers to take it back for a few seconds. `node` goes anywhere in the page.
export function useUndoToast() {
  const [toast, setToast] = useState<Toast | null>(null)
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(t)
  }, [toast])
  const node =
    toast &&
    createPortal(
      <div
        key={toast.id}
        role="status"
        className="toast-in fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-50 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-4 rounded-pill bg-text py-2 pr-2 pl-5 text-sm font-medium text-bg md:bottom-8"
      >
        <span className="min-w-0 truncate">{toast.text}</span>
        {toast.undo && (
          <button
            type="button"
            onClick={() => {
              toast.undo?.()
              setToast(null)
            }}
            className={`h-9 shrink-0 rounded-pill bg-bg/20 px-4 font-semibold ${focusRing}`}
          >
            Undo
          </button>
        )}
      </div>,
      document.body,
    )
  return { node, notify: (text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo }) }
}
