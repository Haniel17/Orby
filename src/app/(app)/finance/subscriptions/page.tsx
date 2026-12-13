import type { Metadata } from 'next'
import { SubscriptionsScreen } from '@/components/finance-pages'

export const metadata: Metadata = { title: 'Subscriptions · Orby' }

export default function SubscriptionsPage() {
  return <SubscriptionsScreen />
}
