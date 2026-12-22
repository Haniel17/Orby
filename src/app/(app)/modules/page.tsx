import type { Metadata } from 'next'
import { ModulesScreen } from '@/components/modules-screen'

export const metadata: Metadata = { title: 'Menu · Orby' }

export default function ModulesPage() {
  return <ModulesScreen />
}
