'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

type Slide = '' | 'nav-forward' | 'nav-back'

// Set by the nav just before a tab is followed (nav.tsx), so the arriving page slides in the way the tab moved;
// any other link leaves it empty and the page rises gently instead.
let nextSlide: Slide = ''
// The page on screen now, so a tab can ease it out the other way while the next page is on its way (.page-leave).
let current: HTMLDivElement | null = null
export function slideNext(slide: Slide) {
  nextSlide = slide
  if (!slide || !current) return
  current.style.setProperty('--slide', slide === 'nav-forward' ? '28px' : '-28px')
  const leaving = current
  leaving.classList.add('page-leave')
  // If the move never happens (a failed load), bring the page back rather than leave it dimmed.
  setTimeout(() => leaving.isConnected && leaving.classList.remove('page-leave'), 2500)
}

// The new page's entrance (styles in globals.css), played as it appears: only opacity and translate move, so phones run
// it on the compositor with no screenshots and nothing frozen. `fade` is for pages inside a section that already slid
// in (Finance's tabs), so the two never stack up.
// Next keeps visited pages alive but hidden and shows them again on a revisit, which replays the CSS animation; layout
// effects run again each time a page is shown, before it paints, so the direction is set fresh for every arrival.
export function PageTransition({ children, fade = false }: { children: ReactNode; fade?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (fade || !ref.current) return
    current = ref.current
    ref.current.classList.remove('nav-forward', 'nav-back', 'page-leave')
    ref.current.style.removeProperty('--slide')
    if (nextSlide) ref.current.classList.add(nextSlide)
    nextSlide = ''
  }, [fade])
  return (
    <div ref={ref} className={fade ? 'page-fade' : 'page-in'}>
      {children}
    </div>
  )
}
