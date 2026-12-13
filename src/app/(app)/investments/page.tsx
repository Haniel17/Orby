import type { Metadata } from 'next'
import { InvestmentsScreen } from '@/components/investments-screen'
import { MarketTheme } from '@/components/market-theme'
import { ModuleRoute } from '@/components/module-route'

export const metadata: Metadata = { title: 'Investments · Orby' }

export default function InvestmentsPage() {
  return (
    <>
      {/* Switches the whole screen to the black market look with green highlights while this page shows, and back when it hides. */}
      <MarketTheme />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[28rem] animate-[market-glow_900ms_ease-out] bg-[radial-gradient(60%_100%_at_50%_0%,color-mix(in_oklab,var(--accent)_7%,transparent),transparent)]"
      />
      <ModuleRoute module="investments" title="Investments">
        <InvestmentsScreen />
      </ModuleRoute>
    </>
  )
}
