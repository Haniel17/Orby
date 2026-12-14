import type { ReactNode } from 'react'
import { AppLock } from '@/components/app-lock'
import { AppNav } from '@/components/nav'
import { OpeningSplash } from '@/components/opening-splash'
import { RecoveryNotice } from '@/components/recovery-notice'
import { SaveStatus } from '@/components/save-status'
import { ThemeSync } from '@/components/theme-sync'
import { OrbyGate, OrbyProvider } from '@/lib/store'

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    // Nothing below loads, data included, until the person has unlocked (app-lock.tsx).
    <AppLock>
      <OrbyProvider>
        <OpeningSplash />
        <div className="min-h-dvh">
          <div data-shell-nav>
            <AppNav />
          </div>
          {/* Content clears the bottom bar on phones and the closed side rail from 768px. The rail opens over the page
            rather than pushing it, so the page never has to be laid out again frame by frame. */}
          <div className="min-w-0 pb-[calc(5.5rem_+_env(safe-area-inset-bottom))] md:pb-0 md:pl-24">
            <main data-shell-main className="mx-auto w-full max-w-[120rem] px-4 py-6 md:px-8 md:py-8">
              <OrbyGate>
                <RecoveryNotice />
                <SaveStatus />
                <ThemeSync />
                {children}
              </OrbyGate>
            </main>
          </div>
        </div>
      </OrbyProvider>
    </AppLock>
  )
}
