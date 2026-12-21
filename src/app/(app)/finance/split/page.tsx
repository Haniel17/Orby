import type { Metadata } from 'next'
import { SplitScreen } from '@/components/split-screen'

export const metadata: Metadata = { title: 'Split · Orby' }

export default function SplitPage() {
  return <SplitScreen />
}
