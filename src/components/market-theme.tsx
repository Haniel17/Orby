'use client'

import { useLayoutEffect } from 'react'

let fadeTimer: number | undefined
// The look we want now. A view transition applies its change a frame later, so a quick in-and-out must not read the
// page's class (still the old one) to decide; every pending switch applies whatever is wanted when it runs.
let want = false

// Turns the dark green market look (themes.css, :root.theme-market) on while the Investments page is shown and off
// when it is not. Next keeps a left page mounted but hidden, and React runs this cleanup when it hides, so the
// theme never follows the user to other pages. The switch crossfades the whole screen where the browser can
// (View Transitions), and otherwise eases every colour, so it never snaps.
function switchTheme(on: boolean) {
  const root = document.documentElement
  if (want === on) return
  want = on
  const apply = () => {
    root.classList.toggle('theme-market', want)
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
  if (typeof document.startViewTransition === 'function') {
    document.startViewTransition(apply)
    return
  }
  root.classList.add('theme-fade')
  apply()
  window.clearTimeout(fadeTimer)
  fadeTimer = window.setTimeout(() => root.classList.remove('theme-fade'), 600)
}

export function MarketTheme() {
  useLayoutEffect(() => {
    switchTheme(true)
    return () => switchTheme(false)
  }, [])
  return null
}
