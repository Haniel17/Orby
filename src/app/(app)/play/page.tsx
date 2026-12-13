import type { Metadata } from 'next'
import { TrailScreen } from '@/components/trail-screen'

export const metadata: Metadata = { title: 'Trail · Orby' }

export default function PlayPage() {
  return <TrailScreen />
}
