import type { ReactNode } from 'react'

// The same entrance between Finance tabs; the tabs themselves (in the layout) stay still.
export default function FinanceTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-[page-in_220ms_cubic-bezier(0.22,1,0.36,1)]">{children}</div>
}
