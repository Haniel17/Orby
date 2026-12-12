import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Finance · Orby' }

export default function FinancePage() {
  return <h1 className="text-2xl font-semibold text-text">Finance</h1>
}
