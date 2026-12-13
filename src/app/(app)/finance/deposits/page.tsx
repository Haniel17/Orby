import type { Metadata } from 'next'
import { DepositsScreen } from '@/components/investments-screen'
import { ModuleRoute } from '@/components/module-route'

export const metadata: Metadata = { title: 'Fixed deposits · Orby' }

export default function DepositsPage() {
  return (
    <ModuleRoute module="investments" title="Fixed deposits">
      <DepositsScreen />
    </ModuleRoute>
  )
}
