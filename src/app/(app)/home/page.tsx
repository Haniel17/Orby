import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Home · Orby' }

export default function HomePage() {
  return <h1 className="text-2xl font-semibold text-text">Home</h1>
}
