import type { Metadata } from 'next'
import { ModuleRoute } from '@/components/module-route'
import { TrailScreen } from '@/components/trail-screen'

export const metadata: Metadata = { title: 'Trail · Orby' }

export default function PlayPage() {
  return (
    <ModuleRoute module="trail" title="Trail">
      <TrailScreen />
    </ModuleRoute>
  )
}
