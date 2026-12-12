'use client'

import Image from 'next/image'
import { useOrby } from '@/lib/store'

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

  // pastel-4 is light in every theme, so the initials use a fixed dark ink that reads on it.
  return (
    <span
      aria-label={label}
      role="img"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-pastel-4 font-semibold text-[#1b1530]"
      style={{ ...style, fontSize: Math.round(size * 0.4) }}
    >
      <span aria-hidden="true">{initials(name)}</span>
    </span>
  )
}
