import type { Metadata } from 'next'
import { ModuleRoute } from '@/components/module-route'
import { OrbitScreen } from '@/components/orbit-screen'

export const metadata: Metadata = { title: 'Orbit · Orby' }

export default function OrbitPage() {
  return (
    <ModuleRoute module="orbit" title="Orbit">
      <OrbitScreen />
    </ModuleRoute>
  )
}
