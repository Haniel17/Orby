import type { ReactNode } from 'react'
import { PageTransition } from '@/components/page-transition'

// Finance's tabs crossfade into each other; the tabs themselves (in the layout) stay still.
export default function FinanceTemplate({ children }: { children: ReactNode }) {
  return <PageTransition fade>{children}</PageTransition>
}
