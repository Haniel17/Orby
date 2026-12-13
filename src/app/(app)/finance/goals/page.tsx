import type { Metadata } from 'next'
import { GoalsScreen } from '@/components/plans-screens'

export const metadata: Metadata = { title: 'Savings goals · Orby' }

export default function GoalsPage() {
  return <GoalsScreen />
}
