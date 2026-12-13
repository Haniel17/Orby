import type { Metadata } from 'next'
import { DebtsScreen } from '@/components/finance-pages'
import { ModuleRoute } from '@/components/module-route'

export const metadata: Metadata = { title: 'Debts · Orby' }

export default function DebtsPage() {
  return (
    <ModuleRoute module="debts" title="Debts">
      <DebtsScreen />
    </ModuleRoute>
  )
}
