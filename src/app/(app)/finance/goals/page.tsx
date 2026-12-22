import type { Metadata } from 'next'
import { ModuleRoute } from '@/components/module-route'
import { GoalsScreen } from '@/components/plans-screens'
import { SharedGoals } from '@/components/shared-goals'

export const metadata: Metadata = { title: 'Savings goals · Orby' }

export default function GoalsPage() {
  return (
    <ModuleRoute module="goals" title="Savings goals">
      <GoalsScreen />
      <SharedGoals />
    </ModuleRoute>
  )
}
