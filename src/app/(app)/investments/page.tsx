import type { Metadata } from 'next'
import { InvestmentsScreen } from '@/components/investments-screen'
import { ModuleRoute } from '@/components/module-route'

export const metadata: Metadata = { title: 'Investments · Orby' }

export default function InvestmentsPage() {
  return (
    <ModuleRoute module="investments" title="Investments">
      <InvestmentsScreen />
    </ModuleRoute>
  )
}
