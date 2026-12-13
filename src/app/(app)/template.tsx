import type { ReactNode } from 'react'

// Remounted by Next on every move between sections, so the new page alone fades in quickly; the old one is
// already gone, so the two never show at once.
export default function AppTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-[page-in_220ms_cubic-bezier(0.22,1,0.36,1)]">{children}</div>
}
