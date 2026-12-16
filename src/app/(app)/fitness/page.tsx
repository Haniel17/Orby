import type { Metadata } from 'next'
import { FitnessScreen } from '@/components/fitness-screen'
import { ModuleRoute } from '@/components/module-route'

export const metadata: Metadata = { title: 'Fitness · Orby' }

export default function FitnessPage() {
  return (
    <ModuleRoute module="fitness" title="Fitness">
      <FitnessScreen />
    </ModuleRoute>
  )
}
