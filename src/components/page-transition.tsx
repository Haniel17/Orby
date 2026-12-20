'use client'

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'

type Slide = '' | 'nav-forward' | 'nav-back'

// Set by the nav just before a tab is followed (nav.tsx), so the arriving page slides in the way the tab moved;
// any other link leaves it empty and the page rises gently instead.
let nextSlide: Slide = ''
// The page on screen now, so a tab can ease it out the other way while the next page is on its way (.page-leave).
let current: HTMLDivElement | null = null
export function slideNext(slide: Slide) {
  nextSlide = slide
  if (slide && current && !swiped) leave(current, slide)
}

// Swiping between tabs (nav.tsx): the page follows the finger, then either settles back or carries on out the way it
// was thrown while the next page glides in from that side, from further off than a tapped tab's.
let swiped = false
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export function dragPage(dx: number) {
  if (!current || still()) return
  current.style.transition = 'none'
  current.style.translate = `${dx}px 0`
  current.style.opacity = String(1 - Math.min(Math.abs(dx) / innerWidth, 1) * 0.6)
}
export function releasePage(slide: Slide) {
  const el = current
  if (!el || still()) return
  swiped = Boolean(slide)
  el.style.transition = 'translate 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out'
  el.style.translate = slide ? `${slide === 'nav-forward' ? -40 : 40}vw 0` : ''
  el.style.opacity = slide ? '0' : ''
  // If the move never happens (a failed load), the page comes back.
  setTimeout(() => el.isConnected && current === el && settle(el), slide ? 2500 : 300)
}
function settle(el: HTMLElement) {
  el.style.removeProperty('translate')
  el.style.removeProperty('opacity')
  el.style.removeProperty('transition')
}

// The page shown now and the one before it, so a page inside a section can tell where it was reached from. Moved
// only when the path really changes, so running the effect again (React does in development) gives the same answer.
let lastPath = ''
let prevPath = ''
// How far down each page inside a section was scrolled when one of its links was followed, so going back up returns
// to the same spot (Finance's overview after opening Analytics, say) instead of the top.
const scrolls = new Map<string, number>()

function setSlide(el: HTMLElement, slide: Slide) {
  el.classList.remove('nav-forward', 'nav-back', 'page-leave')
  el.style.removeProperty('--slide')
  if (slide) el.classList.add(slide)
}

// Eases a page out the way the move goes while the next one is on its way (.page-leave); if the move never happens
// (a failed load), the page comes back rather than staying dimmed.
function leave(el: HTMLElement, slide: Exclude<Slide, ''>) {
  el.style.setProperty('--slide', slide === 'nav-forward' ? '28px' : '-28px')
  el.classList.add('page-leave')
  setTimeout(() => el.isConnected && el.classList.remove('page-leave'), 2500)
}

// The new page's entrance (styles in globals.css), played as it appears: only opacity and translate move, so phones run
// it on the compositor with no screenshots and nothing frozen.
// `nested` is for pages inside a section (Finance's own pages): going deeper glides in from the right, going back up
// from the left, and the page being left eases out the other way. Reached from another section, the section itself
// already slid in, so the nested page stays still and the two never stack up.
// Next keeps visited pages alive but hidden and shows them again on a revisit, which replays the CSS animation; layout
// effects run again each time a page is shown, before it paints, so the direction is set fresh for every arrival.
export function PageTransition({ children, nested = false }: { children: ReactNode; nested?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  useLayoutEffect(() => {
    if (pathname === lastPath) return
    prevPath = lastPath
    lastPath = pathname
  }, [pathname])
  // Runs as the page appears (and again when a kept page is shown), never on a move inside it, so a section's own
  // entrance doesn't replay while its pages change.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    if (nested) {
      const section = '/' + pathname.split('/')[1]
      const from = prevPath
      const within = from !== pathname && (from === section || from.startsWith(section + '/'))
      const back = within && pathname.length < from.length
      el.classList.toggle('page-in', within)
      setSlide(el, within ? (back ? 'nav-back' : 'nav-forward') : '')
      const y = back ? scrolls.get(pathname) : undefined
      if (y !== undefined) {
        // Again on the next frame: the router's own scroll to the top lands after this effect.
        scrollTo(0, y)
        requestAnimationFrame(() => scrollTo(0, y))
      }
    } else {
      current = el
      settle(el)
      setSlide(el, nextSlide)
      if (swiped && nextSlide) el.style.setProperty('--slide', nextSlide === 'nav-forward' ? '40vw' : '-40vw')
      // Cleared after this commit rather than now, so a second run of this effect still sees them.
      setTimeout(() => {
        nextSlide = ''
        swiped = false
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival; pathname is read, not followed
  }, [nested])

  // Inside a section its own links (the hub's tiles, Back) ease this page out as they are followed. A link to the same
  // page, such as one that only opens a sheet, leaves it be.
  useEffect(() => {
    if (!nested) return
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a')
      if (!a || a.target || !ref.current) return
      const url = new URL(a.href, location.href)
      const section = '/' + location.pathname.split('/')[1]
      if (url.origin !== location.origin || url.pathname === location.pathname) return
      if (url.pathname !== section && !url.pathname.startsWith(section + '/')) return
      scrolls.set(location.pathname, scrollY)
      leave(ref.current, url.pathname.length > location.pathname.length ? 'nav-forward' : 'nav-back')
    }
    // On the way down, before the link itself handles the click (it marks the click handled as it takes over).
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [nested])

  return (
    <div ref={ref} className={nested ? undefined : 'page-in'}>
      {children}
    </div>
  )
}
