import type { ReactNode } from 'react'
import { FinanceQuickAdd } from '@/components/finance-screen'
import { FinanceTabs } from '@/components/finance-tabs'

// Every Finance page shares the section tabs and the add expense / income / transfer sheet.
export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <FinanceTabs />
      <FinanceQuickAdd />
      {children}
    </>
  )
}
