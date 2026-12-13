import { ViewTransition, type ReactNode } from 'react'

// The same move between Finance tabs; the tabs themselves (in the layout) stay still.
export default function FinanceTemplate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <div>{children}</div>
    </ViewTransition>
  )
}
