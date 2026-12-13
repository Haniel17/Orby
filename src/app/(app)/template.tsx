import type { ReactNode } from 'react'
import { PageTransition } from '@/components/page-transition'

// Remounted by Next on every move between sections, so the old page leaves and the new one arrives (page-transition.tsx).
export default function AppTemplate({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
