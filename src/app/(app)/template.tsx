import type { ReactNode } from 'react'

// Remounted by Next on every move between sections, so each page fades and lifts into place. Reduced motion turns
// the animation off (globals.css).
export default function AppTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-[page-in_380ms_cubic-bezier(0.22,1,0.36,1)]">{children}</div>
}
