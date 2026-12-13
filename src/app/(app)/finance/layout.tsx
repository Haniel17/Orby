import type { ReactNode } from 'react'
import { FinanceQuickAdd } from '@/components/finance-screen'
import { FinanceBack } from '@/components/finance-tabs'

// Every Finance page shares the back button and the add expense / income / transfer sheet.
export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <FinanceBack />
      <FinanceQuickAdd />
      {children}
    </>
  )
}
