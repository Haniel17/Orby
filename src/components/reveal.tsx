'use client'

import type { ReactNode } from 'react'
import { useLinger } from '@/lib/use-linger'

// A section that opens and closes by sliding its height (globals.css .reveal) instead of popping in. It stays mounted
// just long enough to slide shut, and is inert while closing so nothing inside it can be tabbed to.
export function Reveal({ open, id, className = '', children }: { open: boolean; id?: string; className?: string; children: ReactNode }) {
  const shown = useLinger(open, 320)
  if (!shown) return null
  return (
    <div id={id} className="reveal" data-open={open || undefined} inert={!open}>
      <div className={`min-h-0 overflow-hidden ${className}`}>{children}</div>
    </div>
  )
}
