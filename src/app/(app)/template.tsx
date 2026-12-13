import { ViewTransition, type ReactNode } from 'react'

// Remounted by Next on every move between sections. Link navigations run as view transitions: the old page fades
// away as the new one lifts into place, so there is never a blank moment between them (globals.css, .page).
// The browser's own back and forward swap instantly, as React leaves those alone.
export default function AppTemplate({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="page" exit="page" default="none">
      <div>{children}</div>
    </ViewTransition>
  )
}
