import type { Metadata } from 'next'
import { InvestmentsScreen } from '@/components/investments-screen'

export const metadata: Metadata = { title: 'Investments · Orby' }

export default function InvestmentsPage() {
  return <InvestmentsScreen />
}
