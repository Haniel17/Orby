import type { Metadata } from 'next'
import { HomeDashboard } from '@/components/home-dashboard'

export const metadata: Metadata = { title: 'Home · Orby' }

export default function HomePage() {
  return <HomeDashboard />
}
