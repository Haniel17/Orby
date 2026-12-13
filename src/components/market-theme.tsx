'use client'

import { useLayoutEffect } from 'react'

// Turns the dark green market look (themes.css, :root.theme-market) on while the Investments page is shown and off
// when it is not. Next keeps a left page mounted but hidden, and React runs this cleanup when it hides, so the
// theme never follows the user to other pages. The colours themselves animate (themes.css), so the switch glides.
export function MarketTheme() {
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.add('theme-market')
    return () => root.classList.remove('theme-market')
  }, [])
  return null
}
