import type { Metadata } from 'next'
import { PlannerScreen } from '@/components/planner-screen'

export const metadata: Metadata = { title: 'Planner · Orby' }

export default function PlannerPage() {
  return <PlannerScreen />
}
