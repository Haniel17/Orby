import type { ReactNode } from 'react'
import { PageTransition } from '@/components/page-transition'

// Finance's own pages glide into each other: deeper from the right, back up from the left (page-transition.tsx).
export default function FinanceTemplate({ children }: { children: ReactNode }) {
  return <PageTransition nested>{children}</PageTransition>
}
