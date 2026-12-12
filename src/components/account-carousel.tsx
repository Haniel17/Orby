'use client'

import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Amount } from '@/components/money'

export interface CarouselAccount {
  id: string
  nickname: string
  kind: 'bank' | 'cash'
  last4?: string
  balance: number // paise
}

const SETTLE_MS = 600

// Horizontal scroll-snap cards. The centred card is the selected one; the others scale down.
// Touch and wheel scroll, and the prev/next buttons and the scroll region work from the keyboard.
export function AccountCarousel({
  accounts,
  selectedId,
  onSelect,
}: {
  accounts: CarouselAccount[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  // While we are animating to a card we picked, scroll events must not pick the cards they pass over.
  const settling = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const count = accounts.length
  const index = Math.max(0, accounts.findIndex(a => a.id === selectedId))

  useEffect(() => {
    const track = trackRef.current
    const card = track?.children[index] as HTMLElement | undefined
    if (!track || !card) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const left = card.offsetLeft + card.offsetWidth / 2 - track.clientWidth / 2
    settling.current = true
    track.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      settling.current = false
    }, SETTLE_MS)
  }, [index])

  function onScroll() {
    const track = trackRef.current
    if (!track || settling.current) return
    const centre = track.scrollLeft + track.clientWidth / 2
    let best = index
    let bestDistance = Infinity
    Array.from(track.children).forEach((el, i) => {
      const card = el as HTMLElement
      const distance = Math.abs(card.offsetLeft + card.offsetWidth / 2 - centre)
      if (distance < bestDistance) {
        best = i
        bestDistance = distance
      }
    })
    if (best !== index) onSelect(accounts[best].id)
  }

  const go = (i: number) => onSelect(accounts[Math.min(count - 1, Math.max(0, i))].id)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div
        ref={trackRef}
        onScroll={onScroll}
        role="region"
        aria-label="Bank accounts"
        tabIndex={0}
        className="relative -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[10%] py-2 md:mx-0 [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-scrollbar]:hidden"
      >
        {accounts.map((a, i) => {
          const active = i === index
          return (
            <div
              key={a.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`Card ${i + 1} of ${count}: ${a.nickname}`}
              aria-current={active ? 'true' : undefined}
              className="flex min-h-44 w-[90%] max-w-sm shrink-0 snap-center flex-col justify-between gap-4 @container rounded-card bg-accent p-4 text-on-accent sm:p-5 transition-transform duration-200 ease-out"
              style={{ transform: `scale(${active ? 1 : 0.92})` }}
            >
              <div className="flex min-w-0 items-start justify-between gap-3">
                <p className="min-w-0 truncate text-base font-semibold" title={a.nickname}>
                  {a.nickname}
                </p>
                <span className="shrink-0 text-xs">{a.kind === 'cash' ? 'Cash' : 'Bank'}</span>
              </div>
              <p className="text-sm">{a.kind === 'cash' || !a.last4 ? 'No card' : `•••• ${a.last4}`}</p>
              <div className="min-w-0">
                <p className="text-xs">Balance</p>
                <Amount paise={a.balance} className="block font-bold whitespace-nowrap text-[clamp(1.125rem,10cqi,1.5rem)]" />
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          aria-label="Previous card"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="grid size-11 place-items-center rounded-pill bg-surface-2 text-text disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <p aria-live="polite" className="text-sm text-muted tabular-nums">
          Card {index + 1} of {count}
        </p>
        <button
          type="button"
          aria-label="Next card"
          onClick={() => go(index + 1)}
          disabled={index >= count - 1}
          className="grid size-11 place-items-center rounded-pill bg-surface-2 text-text disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  )
}
