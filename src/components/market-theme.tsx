'use client'

import { useLayoutEffect } from 'react'

let gliding = false

// Glides the screen from its current colours to new ones: a cover in the old background colour is laid over
// everything, the colours switch underneath at once, and the cover fades away. Only the cover's opacity changes,
// which phones run off the main thread, instead of repainting every element on every frame.
// Call it just before switching the colours. A change while one is already gliding keeps the first cover.
export function glideColours() {
  if (gliding || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  gliding = true
  const cover = document.createElement('div')
  cover.setAttribute('aria-hidden', 'true')
  cover.style.cssText = `position:fixed;inset:0;z-index:90;pointer-events:none;background:${getComputedStyle(document.body).backgroundColor}`
  document.body.append(cover)
  cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }).finished.finally(() => {
    cover.remove()
    gliding = false
  })
}

// Turns the dark green market look (themes.css, :root.theme-market) on while the Investments page is shown and off
// when it is not. Next keeps a left page mounted but hidden, and React runs this cleanup when it hides, so the
// theme never follows the user to other pages. Both switches glide (glideColours).
export function MarketTheme() {
  useLayoutEffect(() => {
    const root = document.documentElement
    glideColours()
    root.classList.add('theme-market')
    return () => {
      glideColours()
      root.classList.remove('theme-market')
    }
  }, [])
  return null
}
