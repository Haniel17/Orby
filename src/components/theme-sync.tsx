'use client'

import { useEffect, useRef } from 'react'
import { glideColours } from '@/components/market-theme'
import { useOrby } from '@/lib/store'
import { lookClasses, LOOKS, THEME_KEY } from '@/lib/themes'

// Applies the look chosen in Settings (saved with the account, so it follows the user to every device) as classes on
// <html> (themes.css). The choice is also kept on this device so the script in app/layout.tsx can apply it before
// the first paint, with no flash of the other look.
export function ThemeSync() {
  const theme = useOrby().state.theme ?? 'light' // light until someone picks otherwise
  const applied = useRef<string | null>(null)
  useEffect(() => {
    const root = document.documentElement
    // A change picked in Settings glides; the first apply on load happens behind the opening animation.
    if (applied.current !== null && applied.current !== theme) glideColours()
    applied.current = theme
    root.classList.remove(...[...root.classList].filter(c => /^(look-|theme-(light|dark)$)/.test(c)))
    if (theme !== 'system') root.classList.add(...lookClasses(theme))
    // The phone's status and browser bars match the chosen look too.
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      meta.content = LOOKS[theme !== 'system' ? theme : meta.media.includes('dark') ? 'dark' : 'light'].swatch[0]
    }
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      // Storage refused: the look still applies once the account loads.
    }
  }, [theme])
  return null
}
