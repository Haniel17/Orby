'use client'

import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, Eye, EyeOff, Nfc, Plus } from 'lucide-react'
import { Amount } from '@/components/money'
import { BankBadge, shortBankName } from '@/components/bank-badge'
import { bankByCode } from '@/lib/banks'

export interface CarouselAccount {
  id: string
  nickname: string
  name: string
  bank?: string
  kind: 'bank' | 'cash'
  last4?: string
  balance: number // paise
}

const SETTLE_MS = 600

// A balance, or dots in its place while balances are hidden. Each change fades in (globals.css, .balance-swap).
export function Balance({ paise, hidden, className = '' }: { paise: number; hidden: boolean; className?: string }) {
  return hidden ? (
    <span key="hidden" aria-label="Balance hidden" className={`balance-swap tabular-nums ${className}`}>
      ₹ ••••••
    </span>
  ) : (
    <Amount key="shown" paise={paise} className={`balance-swap ${className}`} />
  )
}
// Each card takes the next pastel, so neighbours never match. Literal classes so Tailwind keeps them.
const TONES = ['bg-pastel-2', 'bg-pastel-4', 'bg-pastel-1', 'bg-pastel-3']

// Horizontal scroll-snap cards. The centred card is the selected one; the others scale down.
// Touch and wheel scroll, and the prev/next buttons and the scroll region work from the keyboard.
export function AccountCarousel({
  accounts,
  selectedId,
  onSelect,
  onOpen,
  hidden = false,
  onToggleHidden,
}: {
  accounts: CarouselAccount[]
  hidden?: boolean // balances show as dots
  onToggleHidden?: () => void // the eye beside each card's balance
  selectedId: string
  onSelect: (id: string) => void
  // Tapping the centred card calls this; tapping a side card centres it first.
  onOpen?: (id: string) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  // While we are animating to a card we picked, scroll events must not pick the cards they pass over.
  const settling = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const count = accounts.length
  const index = Math.max(
    0,
    accounts.findIndex(a => a.id === selectedId),
  )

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
        className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[10%] pt-2 pb-10 -mb-8 md:mx-0 md:[mask-image:linear-gradient(to_right,transparent,black_2.5rem,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-scrollbar]:hidden"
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
              className={`relative isolate flex aspect-[1.586] w-[86%] max-w-sm shrink-0 snap-center flex-col justify-between gap-1 @container overflow-hidden rounded-[1.25rem] p-4 text-on-pastel shadow-[0_22px_40px_-20px_rgb(0_0_0/0.5),0_2px_6px_-2px_rgb(0_0_0/0.18),inset_0_1px_0_rgb(255_255_255/0.5),inset_0_0_0_1px_rgb(0_0_0/0.06)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${TONES[i % TONES.length]}`}
              // Side cards turn away a little, like cards fanned in a hand.
              style={{ transform: active ? 'none' : `perspective(900px) rotateY(${i < index ? 10 : -10}deg) scale(0.9)` }}
            >
              {/* Card art: a light sheen from the top corner, two faint rings and a shade along the bottom edge. */}
              <span aria-hidden="true" className="card-art" />
              <div className="flex min-w-0 items-center gap-3">
                <BankBadge bank={a.bank} kind={a.kind} className="size-9" />
                <div className="min-w-0 flex-1">
                  <p translate="no" className="truncate text-base leading-tight font-semibold" title={a.nickname}>
                    {a.nickname}
                  </p>
                  <p className="truncate text-xs font-medium opacity-75">
                    {a.kind === 'cash' ? 'Cash' : shortBankName(bankByCode(a.bank)?.name ?? a.name)}
                  </p>
                </div>
                {a.kind === 'bank' && <Nfc aria-hidden="true" className="size-5 shrink-0 opacity-60" />}
              </div>
              <div className="flex min-w-0 items-center justify-between gap-3">
                {a.kind === 'bank' ? <span aria-hidden="true" className="card-chip" /> : <span />}
                {onOpen && (
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-pill bg-text px-3 text-xs font-semibold text-bg transition-opacity duration-200 ${
                      active ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <Plus className="size-3.5" />
                    Add
                  </span>
                )}
              </div>
              <p className="card-number shrink-0 truncate text-[clamp(0.8125rem,5cqi,1rem)] font-semibold tracking-[0.16em] tabular-nums">
                {a.kind === 'cash' ? 'Cash in hand' : a.last4 ? `••••  ••••  ••••  ${a.last4}` : 'No card linked'}
              </p>
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-xs font-medium opacity-75">Balance</p>
                  {onToggleHidden && (
                    // Above the card's own tap target, so it shows or hides every balance without opening the card.
                    <button
                      type="button"
                      aria-pressed={!hidden}
                      aria-label={hidden ? 'Show balances' : 'Hide balances'}
                      tabIndex={active ? 0 : -1}
                      onClick={onToggleHidden}
                      className="relative z-10 -my-1.5 grid size-8 place-items-center rounded-full transition-[background-color,scale] hover:bg-on-pastel/10 active:scale-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {hidden ? <Eye aria-hidden="true" className="size-4" /> : <EyeOff aria-hidden="true" className="size-4" />}
                    </button>
                  )}
                </div>
                <Balance
                  paise={a.balance}
                  hidden={hidden}
                  className="block font-bold tracking-tight whitespace-nowrap text-[clamp(1.25rem,10cqi,1.75rem)]"
                />
              </div>
              {onOpen && (
                <button
                  type="button"
                  aria-label={active ? `Add money in or out of ${a.nickname}` : `Show ${a.nickname}`}
                  onClick={() => (active ? onOpen(a.id) : go(i))}
                  className="absolute inset-0 rounded-[1.25rem] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                />
              )}
            </div>
          )
        })}
      </div>

      {/* Phone: swipe the cards, one dot per card. 768px+: arrows either side of the dots. */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          aria-label="Previous card"
          onClick={() => go(index - 1)}
          disabled={index === 0}
          className="hidden size-10 place-items-center rounded-pill bg-surface text-text disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:grid"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <div className="flex items-center">
          {accounts.map((a, i) => (
            <button
              key={a.id}
              type="button"
              aria-label={`Show ${a.nickname}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => go(i)}
              className="grid h-6 place-items-center px-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              <span
                aria-hidden="true"
                className={`block h-2 rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                  i === index ? 'w-6 bg-text' : 'w-2 bg-text/20'
                }`}
              />
            </button>
          ))}
          <p aria-live="polite" className="sr-only">
            Card {index + 1} of {count}
          </p>
        </div>
        <button
          type="button"
          aria-label="Next card"
          onClick={() => go(index + 1)}
          disabled={index >= count - 1}
          className="hidden size-10 place-items-center rounded-pill bg-surface text-text disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:grid"
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  )
}
