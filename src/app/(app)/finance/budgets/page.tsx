import type { Metadata } from 'next'
import { BudgetsScreen } from '@/components/plans-screens'

export const metadata: Metadata = { title: 'Budgets · Orby' }

export default function BudgetsPage() {
  return <BudgetsScreen />
}
