import type { ReactNode } from 'react'
import { AppNav } from '@/components/nav'
import { OpeningSplash } from '@/components/opening-splash'
import { RecoveryNotice } from '@/components/recovery-notice'
import { SaveStatus } from '@/components/save-status'
import { ThemeSync } from '@/components/theme-sync'
import { OrbyGate, OrbyProvider } from '@/lib/store'

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <OrbyProvider>
      <OpeningSplash />
      <div className="group/app min-h-dvh">
        <div data-shell-nav>
          <AppNav />
        </div>
        {/* Content clears the bottom bar on phones and the side rail from 768px, and slides over with the rail as it opens (same timing as nav.tsx). */}
        <div className="min-w-0 pb-[calc(5.5rem_+_env(safe-area-inset-bottom))] md:pb-0 md:pl-24 md:transition-[padding] md:duration-300 md:ease-[cubic-bezier(0.22,1,0.36,1)] md:group-has-[nav:hover]/app:pl-60 md:group-has-[nav:hover]/app:delay-100 md:group-has-[nav_:focus-visible]/app:pl-60 motion-reduce:transition-none">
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
  )
}
