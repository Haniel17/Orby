import { ViewTransition, type ReactNode } from 'react'

// The handover between pages, run by the browser's view transitions (styles in globals.css). Tabs in the nav tag their
// links nav-forward or nav-back, so the page slides the way the tab moved; every other link crossfades with a gentle
// rise. Browsers without view transitions get a short fade-in instead (.page-fallback).
const KIND = { 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'page' }

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={KIND} exit={KIND} default="none">
      <div className="page-fallback">{children}</div>
    </ViewTransition>
  )
}
