import type { ReactNode } from 'react'
import { PageTransition } from '@/components/page-transition'

// The same handover between Finance tabs; the tabs themselves (in the layout) stay still.
export default function FinanceTemplate({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>
}
