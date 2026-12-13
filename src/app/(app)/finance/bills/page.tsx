import type { Metadata } from 'next'
import { BillsScreen } from '@/components/finance-pages'

export const metadata: Metadata = { title: 'Bills · Orby' }

export default function BillsPage() {
  return <BillsScreen />
}
