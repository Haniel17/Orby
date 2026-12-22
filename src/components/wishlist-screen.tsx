'use client'

import { useId, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { Reveal } from '@/components/reveal'
import { ArrowRight, Check, ExternalLink, Gift, Pencil, Plus, RotateCcw, X } from 'lucide-react'
import { PageTitle } from '@/components/finance-pages'
import { formatINR, parseRupees } from '@/lib/money'
import { useOrby } from '@/lib/store'
import {
  checkWishInput,
  openWishes,
  PRIORITY_LABEL,
  sortWishes,
  WISH_NAME_MAX,
  wishTotal,
  type Wish,
  type WishError,
  type WishInput,
  type WishPriority,
} from '@/lib/wishlist'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing} aria-invalid:outline-2 aria-invalid:outline-danger`
// Each priority keeps one pastel everywhere: the chips here and the dots on Home's note.
export const PRIORITY_FILL: Record<WishPriority, string> = { 1: 'bg-pastel-1', 2: 'bg-pastel-2', 3: 'bg-muted' }
const PRIORITIES: WishPriority[] = [1, 2, 3]
// The summary tiles: the same tones, in tile strength.
const PRIORITY_TILE: Record<WishPriority, string> = { 1: 'bg-pastel-1', 2: 'bg-pastel-2', 3: 'bg-pastel-4' }

// On phones the form sits below the list, so editing brings it into view.
const showForm = () => requestAnimationFrame(() => document.getElementById('wish-form')?.scrollIntoView({ block: 'nearest' }))

export function WishlistScreen() {
  const { state } = useOrby()
  const list = state.wishlist ?? []
  const open = openWishes(list)
  const bought = sortWishes(list).filter(w => w.bought)
  const [editing, setEditing] = useState<Wish | null>(null)
  const [showBought, setShowBought] = useState(false)
  const total = wishTotal(list)
  const edit = (w: Wish) => {
    setEditing(w)
    showForm()
  }

  return (
    <div className="flex min-w-0 flex-col gap-5 [&>*:first-child]:mb-0">
      <PageTitle
        title="Wishlist"
        sub="What you want to buy, most wanted first."
        figure={
          total > 0 && (
            <div className="sm:text-right">
              <p className="text-xs font-medium text-muted">Left to buy</p>
              <p className="text-2xl font-bold tracking-tight whitespace-nowrap text-text tabular-nums">{formatINR(total)}</p>
            </div>
          )
        }
      />

      {open.length > 0 && (
        <nav aria-label="Wishes by priority" className="grid grid-cols-3 gap-3 md:gap-4">
          {PRIORITIES.map(p => {
            const group = open.filter(w => w.priority === p)
            const sum = wishTotal(group)
            return (
              <a
                key={p}
                href={`#wish-p${p}`}
                aria-disabled={group.length === 0}
                className={`flex min-w-0 flex-col gap-1 rounded-card p-3.5 text-on-pastel transition-transform active:scale-[0.98] aria-disabled:pointer-events-none aria-disabled:opacity-55 md:p-5 ${PRIORITY_TILE[p]} ${focusRing}`}
              >
                <span className="truncate text-xs font-semibold md:text-sm">{PRIORITY_LABEL[p]}</span>
                <span className="text-2xl font-bold tracking-tight tabular-nums md:text-3xl">{group.length}</span>
                <span className="truncate text-xs tabular-nums opacity-75 md:text-sm">
                  {sum > 0 ? formatINR(sum) : group.length > 0 ? 'No prices' : '—'}
                </span>
              </a>
            )
          })}
        </nav>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <section
          id="wish-form"
          aria-labelledby="wish-form-heading"
          className="order-last scroll-mt-4 scroll-mb-28 rounded-card bg-surface p-5 md:p-6 lg:sticky lg:top-6 lg:order-none"
        >
          <h2 id="wish-form-heading" className="text-lg font-semibold text-text">
            {editing ? 'Edit wish' : 'Add a wish'}
          </h2>
          {/* Keyed so a new edit starts from that wish's values. */}
          <WishForm key={editing?.id ?? 'new'} editing={editing} onDone={() => setEditing(null)} />
        </section>

        <section aria-labelledby="wish-list-heading" className="flex min-w-0 flex-col gap-5 rounded-card bg-surface p-5 md:p-6">
          <h2 id="wish-list-heading" className="sr-only">
            Your wishes
          </h2>
          {open.length === 0 ? (
            <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed border-border p-6 text-center">
              <div className="flex max-w-64 flex-col items-center gap-3">
                <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-pastel-3 text-on-pastel">
                  <Gift className="size-5" />
                </span>
                <p className="text-sm text-muted">
                  {list.length === 0 ? 'Nothing here yet. Add the first thing you’re saving for.' : 'You bought everything on your list.'}
                </p>
              </div>
            </div>
          ) : (
            PRIORITIES.map(p => {
              const group = open.filter(w => w.priority === p)
              if (group.length === 0) return null
              return (
                <div key={p} id={`wish-p${p}`} className="scroll-mt-6">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-text">
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${PRIORITY_FILL[p]}`} />
                    {PRIORITY_LABEL[p]}
                    <span className="font-medium text-muted">{group.length}</span>
                  </h3>
                  <ul className="mt-2 flex flex-col gap-2">
                    {group.map(w => (
                      <WishRow key={w.id} wish={w} onEdit={() => edit(w)} editing={editing?.id === w.id} />
                    ))}
                  </ul>
                </div>
              )
            })
          )}
          {bought.length > 0 && (
            <div className="border-t border-border pt-4">
              <button
                type="button"
                aria-expanded={showBought}
                onClick={() => setShowBought(s => !s)}
                className={`-ml-2 min-h-11 rounded-pill px-2 text-sm font-semibold text-muted hover:text-text ${focusRing}`}
              >
                {showBought ? 'Hide bought' : `Bought · ${bought.length}`}
              </button>
              <Reveal open={showBought}>
                <ul className="flex flex-col gap-2 pt-2">
                  {bought.map(w => (
                    <WishRow key={w.id} wish={w} onEdit={() => edit(w)} editing={editing?.id === w.id} />
                  ))}
                </ul>
              </Reveal>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function WishRow({ wish, onEdit, editing }: { wish: Wish; onEdit(): void; editing: boolean }) {
  const { toggleWishBought, removeWish } = useOrby()
  return (
    <li
      className={`flex min-h-16 items-center gap-2.5 rounded-2xl bg-surface-2 py-2 pr-1.5 pl-3 transition-colors ${editing ? 'ring-2 ring-text' : ''}`}
    >
      <button
        type="button"
        aria-pressed={!!wish.bought}
        aria-label={wish.bought ? `Not bought yet: ${wish.name}` : `Mark bought: ${wish.name}`}
        onClick={() => toggleWishBought(wish.id)}
        className={`grid size-9 shrink-0 place-items-center rounded-full border-2 transition-colors ${focusRing} ${
          wish.bought
            ? 'border-success bg-success text-bg'
            : 'border-muted/50 bg-surface text-transparent hover:border-text hover:text-muted'
        }`}
      >
        {wish.bought ? <RotateCcw aria-hidden="true" className="size-3.5" /> : <Check aria-hidden="true" className="size-4" />}
      </button>
      <div className="min-w-0 flex-1">
        <p translate="no" className={`text-base font-medium wrap-break-word ${wish.bought ? 'text-muted line-through' : 'text-text'}`}>
          {wish.name}
        </p>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted tabular-nums">
          {wish.price !== undefined && <span className="font-semibold text-text">{formatINR(wish.price)}</span>}
          {wish.link && (
            <a
              href={wish.link}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={`inline-flex items-center gap-1 rounded-pill underline-offset-2 hover:text-text hover:underline ${focusRing}`}
            >
              {new URL(wish.link).hostname.replace(/^www\./, '')}
              <ExternalLink aria-hidden="true" className="size-3.5" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </p>
      </div>
      <button
        type="button"
        aria-label={`Edit ${wish.name}`}
        onClick={onEdit}
        className={`grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-bg hover:text-text ${focusRing}`}
      >
        <Pencil aria-hidden="true" className="size-4" />
      </button>
      <button
        type="button"
        aria-label={`Remove ${wish.name}`}
        onClick={() => removeWish(wish.id)}
        className={`grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-bg hover:text-danger ${focusRing}`}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  )
}

function WishForm({ editing, onDone }: { editing: Wish | null; onDone(): void }) {
  const { addWish, updateWish } = useOrby()
  const id = useId()
  const [name, setName] = useState(editing?.name ?? '')
  const [price, setPrice] = useState(editing?.price !== undefined ? String(editing.price / 100) : '')
  const [link, setLink] = useState(editing?.link ?? '')
  const [priority, setPriority] = useState<WishPriority>(editing?.priority ?? 1)
  const [error, setError] = useState<WishError | null>(null)
  const [added, setAdded] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    let paise: number | undefined
    if (price.trim() !== '') {
      const p = parseRupees(price)
      if (!p.ok) return setError({ field: 'price', message: p.error })
      paise = p.paise
    }
    const input: WishInput = {
      name,
      priority,
      ...(paise !== undefined ? { price: paise } : {}),
      ...(link.trim() ? { link: link.trim() } : {}),
    }
    const problem = checkWishInput(input)
    if (problem) return setError(problem)
    if (editing) {
      updateWish(editing.id, input)
      onDone()
      return
    }
    addWish(input)
    setAdded(`Added ${name.trim()}`)
    setName('')
    setPrice('')
    setLink('')
    setError(null)
  }
  const invalid = (f: WishError['field']) => (error?.field === f ? { 'aria-invalid': true, 'aria-describedby': `${id}-err` } : {})

  return (
    <form noValidate onSubmit={submit} className="mt-4 flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-name`} className="text-sm font-medium text-text">
          What do you want?
        </label>
        <input
          id={`${id}-name`}
          autoComplete="off"
          maxLength={WISH_NAME_MAX}
          placeholder="Running shoes"
          value={name}
          onChange={e => {
            setName(e.target.value)
            setError(null)
            setAdded('')
          }}
          className={fieldClass}
          {...invalid('name')}
        />
      </div>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-text">How much do you want it?</legend>
        <div className="grid grid-cols-3 gap-2">
          {PRIORITIES.map(p => (
            <button
              key={p}
              type="button"
              aria-pressed={priority === p}
              onClick={() => setPriority(p)}
              className={`flex min-h-11 items-center justify-center gap-1.5 rounded-pill px-2 text-sm font-semibold transition-colors ${focusRing} ${
                priority === p ? 'bg-text text-bg' : 'bg-surface-2 text-text hover:bg-bg'
              }`}
            >
              <span aria-hidden="true" className={`hidden size-2 shrink-0 rounded-full sm:block ${PRIORITY_FILL[p]}`} />
              <span className="truncate">{PRIORITY_LABEL[p]}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-price`} className="text-sm font-medium text-text">
            Price (₹, optional)
          </label>
          <input
            id={`${id}-price`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="4,999"
            value={price}
            onChange={e => {
              setPrice(e.target.value)
              setError(null)
            }}
            className={`${fieldClass} tabular-nums`}
            {...invalid('price')}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-link`} className="text-sm font-medium text-text">
            Link (optional)
          </label>
          <input
            id={`${id}-link`}
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://"
            value={link}
            onChange={e => {
              setLink(e.target.value)
              setError(null)
            }}
            className={fieldClass}
            {...invalid('link')}
          />
        </div>
      </div>
      <p id={`${id}-err`} role="alert" className="text-sm text-danger empty:hidden">
        {error?.message}
      </p>
      <div className="flex gap-3">
        {editing && (
          <button
            type="button"
            onClick={onDone}
            className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold text-text ${focusRing}`}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className={`inline-flex flex-1 items-center justify-center gap-2 rounded-pill bg-text px-5 py-3 font-semibold text-bg transition-transform active:scale-[0.98] ${focusRing}`}
        >
          {editing ? (
            'Save changes'
          ) : (
            <>
              <Plus aria-hidden="true" className="size-4" />
              Add to wishlist
            </>
          )}
        </button>
      </div>
      <p aria-live="polite" className="flex items-center justify-center gap-1.5 text-sm font-medium text-success empty:hidden">
        {added && (
          <>
            <Check aria-hidden="true" className="size-4" />
            {added}
          </>
        )}
      </p>
    </form>
  )
}

const NOTE_ITEMS = 4

// Home's sticky note: the most wanted things still to buy on a yellow note with a strip of tape, tilted a little,
// straightening when pointed at. The whole note opens the wishlist.
export function WishNote() {
  const { state } = useOrby()
  const list = state.wishlist ?? []
  const open = openWishes(list)
  const top = open.slice(0, NOTE_ITEMS)
  const total = wishTotal(list)
  return (
    <section aria-labelledby="wish-note-heading" className="relative h-full pt-3">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 z-10 h-6 w-24 -translate-x-1/2 -rotate-2 rounded-[3px] bg-surface/70 shadow-[0_1px_2px_rgb(0_0_0/0.08)] backdrop-blur-sm"
      />
      <Link
        href="/wishlist"
        // Straight on phones, where it sits in a single column of straight cards; tilted where cards sit side by side.
        className={`group relative flex h-full flex-col gap-3 overflow-hidden rounded-[10px_10px_28px_10px] bg-pastel-3 p-5 pt-6 text-on-pastel shadow-[0_22px_34px_-24px_rgb(0_0_0/0.55)] transition-[rotate,translate,box-shadow] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-[0_26px_38px_-22px_rgb(0_0_0/0.5)] md:-rotate-[1.2deg] md:p-6 md:pt-7 md:hover:rotate-0 ${top.length > 0 ? 'min-h-56' : ''} ${focusRing}`}
      >
        <span className="flex items-center justify-between gap-3">
          <h2 id="wish-note-heading" className="text-lg font-semibold">
            Wishlist
          </h2>
          <span className="rounded-pill bg-on-pastel/10 px-2.5 py-0.5 text-xs font-semibold tabular-nums">
            {open.length === 0 ? 'Empty' : `${open.length} to buy`}
          </span>
        </span>
        {top.length === 0 ? (
          <span className="flex flex-1 flex-col items-start justify-center gap-3">
            <span className="text-sm opacity-80">Jot down what you’re saving for, most wanted first.</span>
            <span className="inline-flex items-center gap-1.5 rounded-pill border border-dashed border-on-pastel/40 px-3 py-1.5 text-sm font-semibold">
              <Plus aria-hidden="true" className="size-4" />
              Add your first wish
            </span>
          </span>
        ) : (
          <ol className="flex flex-1 flex-col">
            {top.map(w => (
              <li key={w.id} className="flex items-center gap-2.5 border-b border-dashed border-on-pastel/20 py-2 last:border-b-0">
                <span
                  aria-hidden="true"
                  className={`size-2.5 shrink-0 rounded-full ring-2 ring-on-pastel/25 ${PRIORITY_FILL[w.priority]}`}
                />
                <span translate="no" className="min-w-0 flex-1 truncate text-sm font-medium">
                  {w.name}
                </span>
                <span className="sr-only">, {PRIORITY_LABEL[w.priority].toLowerCase()}</span>
                {w.price !== undefined && <span className="shrink-0 text-sm font-semibold tabular-nums">{formatINR(w.price)}</span>}
              </li>
            ))}
          </ol>
        )}
        <span className={`items-center justify-between gap-3 text-xs font-semibold ${top.length > 0 ? 'flex' : 'hidden'}`}>
          <span className="opacity-75">
            {total > 0 ? `${formatINR(total)} in all` : open.length > NOTE_ITEMS ? `+${open.length - NOTE_ITEMS} more` : ''}
          </span>
          <span className="inline-flex items-center gap-1">
            {open.length > NOTE_ITEMS ? `See all ${open.length}` : 'Open'}
            <ArrowRight aria-hidden="true" className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </span>
        {/* The folded corner. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-0 size-7 rounded-tl-lg bg-[linear-gradient(135deg,rgb(0_0_0/0.10)_0%,rgb(0_0_0/0.04)_50%,transparent_50%)]"
        />
      </Link>
    </section>
  )
}
