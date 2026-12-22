import type { ReactNode } from 'react'
import { AppLock } from '@/components/app-lock'
import { ConsentGate } from '@/components/consent-gate'
import { LowBalance } from '@/components/low-balance'
import { AppNav } from '@/components/nav'
import { OpeningSplash } from '@/components/opening-splash'
import { PointsBurst } from '@/components/points-burst'
import { RecoveryNotice } from '@/components/recovery-notice'
import { SetupGate } from '@/components/setup'
import { SaveStatus } from '@/components/save-status'
import { ThemeSync } from '@/components/theme-sync'
import { LanguageSync } from '@/components/language-sync'
import { OrbyGate, OrbyProvider } from '@/lib/store'

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <OrbyProvider>
      <OpeningSplash />
      <AppLock>
        <div className="min-h-dvh">
          <ConsentGate />
          <SetupGate>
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
                  <LanguageSync />
                  {children}
                  <LowBalance />
                  <PointsBurst />
                </OrbyGate>
              </main>
            </div>
          </SetupGate>
        </div>
      </AppLock>
    </OrbyProvider>
  )
}
