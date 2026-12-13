import type { Metadata } from 'next'
import { AccountsScreen } from '@/components/finance-pages'

export const metadata: Metadata = { title: 'Accounts · Orby' }

export default function AccountsPage() {
  return <AccountsScreen />
}
