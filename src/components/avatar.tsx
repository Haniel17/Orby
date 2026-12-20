'use client'

import Image from 'next/image'
import { useOrby } from '@/lib/store'

// Where the tapped picture sat (Home's header), so the profile's picture can grow out of that spot (menu-screen.tsx).
let heroFrom: DOMRect | null = null
export const flyFrom = (el: Element) => {
  heroFrom = el.getBoundingClientRect()
}
// Plays once, on the arrival that follows the tap; any other way in leaves the picture where it is.
export function flyIn(el: HTMLElement) {
  const from = heroFrom
  heroFrom = null
  if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const to = el.getBoundingClientRect()
  const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`
  el.animate([{ transform: start }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
}

// First letter of the first and last word, max two. Uses code points so accented or emoji names don't split.
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const first = Array.from(words[0])[0]
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : ''
  return (first + last).toLocaleUpperCase()
}

export function Avatar({ size }: { size: number }) {
  const { name, photo } = useOrby().state.profile
  const style = { width: size, height: size }
  const label = name.trim() || 'Profile'

  if (photo) {
    return (
      <Image
        src={photo}
        alt={name.trim() ? `${name.trim()}'s profile picture` : 'Profile picture'}
        width={size}
        height={size}
        unoptimized
        className="rounded-full object-cover"
        style={style}
      />
    )
  }

  return (
    <span
      aria-label={label}
      role="img"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-pastel-4 font-semibold text-on-pastel"
      style={{ ...style, fontSize: Math.round(size * 0.4) }}
    >
      <span aria-hidden="true">{initials(name)}</span>
    </span>
  )
}
