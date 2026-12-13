import type { Metadata } from 'next'
import { AnalyticsScreen } from '@/components/finance-pages'

export const metadata: Metadata = { title: 'Analytics · Orby' }

export default function AnalyticsPage() {
  return <AnalyticsScreen />
}
