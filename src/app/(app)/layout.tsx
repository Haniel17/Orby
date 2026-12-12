import type { ReactNode } from 'react'
import { AppNav } from '@/components/nav'
import { RecoveryNotice } from '@/components/recovery-notice'
import { SaveStatus } from '@/components/save-status'
import { OrbyGate } from '@/lib/store'

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <AppNav />
      {/* Content clears the bottom bar on phones and the side rail or menu from 768px. */}
      <div className="min-w-0 pb-[calc(5.5rem_+_env(safe-area-inset-bottom))] md:pb-0 md:pl-20 lg:pl-60">
        <header aria-hidden="true" className="f1-only">
          <div className="f1-strip" />
          <div className="flex gap-2 px-4 pt-3">
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="size-3 rounded-full bg-accent" />
            ))}
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl px-4 py-6 md:px-8 md:py-8">
          <OrbyGate>
            <RecoveryNotice />
            <SaveStatus />
            {children}
          </OrbyGate>
        </main>
      </div>
    </div>
  )
}
