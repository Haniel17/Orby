import type { Metadata } from 'next'
import { InvestmentsScreen } from '@/components/investments-screen'
import { MarketTheme } from '@/components/market-theme'
import { ModuleRoute } from '@/components/module-route'

export const metadata: Metadata = { title: 'Investments · Orby' }

export default function InvestmentsPage() {
  return (
    <>
      {/* Switches the whole screen to the black market look with green highlights, and its top glow (globals.css), while this page shows. */}
      <MarketTheme />
      <ModuleRoute module="investments" title="Investments">
        <InvestmentsScreen />
      </ModuleRoute>
    </>
  )
}
