import type { Metadata } from 'next'
import { ModuleRoute } from '@/components/module-route'
import { PlannerScreen } from '@/components/planner-screen'

export const metadata: Metadata = { title: 'Planner · Orby' }

export default function PlannerPage() {
  return (
    <ModuleRoute module="planner" title="Planner">
      <PlannerScreen />
    </ModuleRoute>
  )
}
