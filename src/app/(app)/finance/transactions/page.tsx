import type { Metadata } from 'next'
import { TransactionsScreen } from '@/components/finance-screen'

export const metadata: Metadata = { title: 'Transactions · Orby' }

export default function TransactionsPage() {
  return <TransactionsScreen />
}
