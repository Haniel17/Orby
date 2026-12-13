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
      <div className="min-w-0 pb-[calc(5.5rem_+_env(safe-area-inset-bottom))] md:pb-0 md:pl-26 lg:pl-66">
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
