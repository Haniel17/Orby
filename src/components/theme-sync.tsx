'use client'

import { useEffect, useRef } from 'react'
import { glideColours } from '@/components/market-theme'
import { useOrby } from '@/lib/store'

export const THEME_KEY = 'orby:theme'
const BAR = { light: '#f6f1e5', dark: '#12110e' }

// Applies the look chosen in Menu (saved with the account, so it follows the user to every device) as a class on
// <html> (themes.css). The choice is also kept on this device so the script in app/layout.tsx can apply it before
// the first paint, with no flash of the other look.
export function ThemeSync() {
  const theme = useOrby().state.theme ?? 'light' // light until someone picks otherwise
  const applied = useRef<string | null>(null)
  useEffect(() => {
    const root = document.documentElement
    // A change picked in Menu glides; the first apply on load happens behind the opening animation.
    if (applied.current !== null && applied.current !== theme) glideColours()
    applied.current = theme
    root.classList.toggle('theme-light', theme === 'light')
    root.classList.toggle('theme-dark', theme === 'dark')
    // The phone's status and browser bars match the chosen look too.
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      const own = meta.media.includes('dark') ? BAR.dark : BAR.light
      meta.content = theme === 'system' ? own : BAR[theme]
    }
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Storage refused: the look still applies once the account loads.
    }
  }, [theme])
  return null
}
