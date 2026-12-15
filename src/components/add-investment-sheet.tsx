'use client'

import { Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { X } from 'lucide-react'
import {
  checkFd,
  checkPurchase,
  matchingHolding,
  normalSymbol,
  saleCash,
  sameCurrency,
  toFd,
  type FdInput,
  type PurchaseInput,
} from '@/lib/investing'
import { formatINR, formatUSD, localToday, maturityValue, parseRupees } from '@/lib/money'
import { useOrby } from '@/lib/store'
import type { Holding } from '@/lib/types'
import { useLinger } from '@/lib/use-linger'

export type InvestKind = 'in-stock' | 'us-stock' | 'mutual-fund' | 'fd'
const KINDS: { value: InvestKind; label: string }[] = [
  { value: 'in-stock', label: 'Indian stock' },
  { value: 'us-stock', label: 'US stock' },
  { value: 'mutual-fund', label: 'Mutual fund' },
  { value: 'fd', label: 'Fixed deposit' },
]
const isInvestKind = (x: string | null): x is InvestKind => KINDS.some(k => k.value === x)

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing}`
const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 })

// Opened by ?add=in-stock, us-stock, mutual-fund or fd on the page that mounts it; closing keeps the page.
export function InvestmentQuickAdd() {
  return (
    <Suspense fallback={null}>
      <UrlDriven />
    </Suspense>
  )
}

function UrlDriven() {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const add = params.get('add')
  return (
    <AddInvestmentSheet
      kind={isInvestKind(add) ? add : null}
      fund={params.get('fund') === '1'}
      more={normalSymbol(params.get('symbol') ?? '').slice(0, 20)}
      onClose={() => router.replace(pathname, { scroll: false })}
    />
  )
}

// Native modal dialog, as the expense sheet: bottom sheet on phones, centred from md. `more` is a held symbol to buy more of.
function AddInvestmentSheet({ kind, fund, more, onClose }: { kind: InvestKind | null; fund: boolean; more: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const shown = useLinger(kind)
  const kindRef = useRef(kind)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    kindRef.current = kind
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (kind && !d.open) d.showModal()
    if (!kind && d.open) d.close()
  }, [kind])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    const onNativeClose = () => {
      if (kindRef.current) onCloseRef.current()
    }
    d.addEventListener('close', onNativeClose)
    return () => d.removeEventListener('close', onNativeClose)
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="invest-title"
      className="sheet m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-lg md:rounded-card"
    >
      {shown && <InvestForm key={`${shown}-${more}`} initial={shown} fund={fund} more={more} onDone={onClose} />}
    </dialog>
  )
}

function InvestForm({ initial, fund, more, onDone }: { initial: InvestKind; fund: boolean; more: string; onDone: () => void }) {
  const { state, groww } = useOrby()
  // With Groww connected, Indian stocks come from Groww only.
  const live = groww.status === 'ok'
  // Fixed deposits are added from Finance › Fixed deposits only.
  const kinds = KINDS.filter(k => (k.value !== 'in-stock' || !live) && (k.value !== 'fd' || initial === 'fd'))
  const [kind, setKind] = useState<InvestKind>(live && initial === 'in-stock' ? 'us-stock' : initial)
  // Buying more of something already held: its kind and symbol are known, so only the purchase is asked for.
  const held = kind !== 'fd' && more ? matchingHolding(state.holdings, kind, more) : undefined
  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="invest-title" className="min-w-0 text-xl font-semibold">
          {held ? (
            <>
              Buy more <span className="text-muted">{normalSymbol(held.symbol)}</span>
            </>
          ) : (
            'Add investment'
          )}
        </h2>
        <button type="button" onClick={onDone} className={`grid size-10 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">Close</span>
        </button>
      </div>
      <div role="group" aria-label="What you bought" className={`grid grid-cols-2 gap-2 ${held ? 'hidden' : ''}`}>
        {kinds.map(k => (
          <button
            key={k.value}
            type="button"
            aria-pressed={kind === k.value}
            onClick={() => setKind(k.value)}
            className={`h-11 rounded-pill px-3 text-sm font-medium transition-colors ${focusRing} ${
              kind === k.value ? 'bg-text text-bg' : 'bg-surface-2 text-text hover:bg-bg'
            }`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {kind === 'fd' ? <FdForm onDone={onDone} /> : <PurchaseForm key={kind} kind={kind} fund={fund} held={held} onDone={onDone} />}
    </div>
  )
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  )
}

function Actions({ onDone, error }: { onDone: () => void; error: string }) {
  return (
    <>
      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onDone}
          className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold text-text ${focusRing}`}
        >
          Cancel
        </button>
        <button type="submit" className={`flex-1 rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent ${focusRing}`}>
          Save
        </button>
      </div>
    </>
  )
}

// A plain decimal like 12 or 12.3456; anything else is NaN, which the checks refuse.
export const parseQty = (text: string) => (/^\d*\.?\d+$/.test(text.trim().replace(/,/g, '')) ? Number(text.trim().replace(/,/g, '')) : NaN)

function PurchaseForm({
  kind,
  fund,
  held,
  onDone,
}: {
  kind: PurchaseInput['kind']
  fund: boolean
  held?: Holding // buying more of this: symbol fixed, today's price filled in
  onDone: () => void
}) {
  const { state, addPurchase } = useOrby()
  const today = localToday().toISOString().slice(0, 10)
  const [symbol, setSymbol] = useState(held?.symbol ?? '')
  const [name, setName] = useState('')
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState(held ? String(held.price / 100) : '')
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')

  const usd = kind === 'us-stock'
  const fmt = usd ? formatUSD : formatINR
  const unit = kind === 'mutual-fund' ? 'units' : 'shares'
  const parsedPrice = parseRupees(price.replace(/^\$\s*/, ''))
  const quantity = parseQty(qty)
  const existing = symbol.trim() ? matchingHolding(state.holdings, kind, symbol) : undefined
  const total = parsedPrice.ok && quantity > 0 ? Math.round(quantity * parsedPrice.paise) : null
  const newAverage =
    existing && total !== null ? Math.round((existing.quantity * existing.buyPrice + total) / (existing.quantity + quantity)) : null
  // Money left by sales in this currency can pay for part or all of it; the amount is the most it can cover unless typed.
  const available = saleCash(state.sales ?? [], k => sameCurrency(k, kind))
  const [useSales, setUseSales] = useState(fund && available > 0)
  const [fromText, setFromText] = useState('')
  const typedFrom = parseRupees(fromText.replace(/^\$\s*/, ''))
  const fromSales = !useSales ? 0 : fromText.trim() === '' ? Math.min(total ?? 0, available) : typedFrom.ok ? typedFrom.paise : NaN

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!parsedPrice.ok && price.trim() !== '') return setError(parsedPrice.error)
    const entry: PurchaseInput = { kind, symbol, name, quantity, price: parsedPrice.ok ? parsedPrice.paise : 0, date }
    const problem = checkPurchase(entry, today)
    if (problem) return setError(problem)
    if (useSales && !(fromSales >= 0 && fromSales <= available && fromSales <= (total ?? 0)))
      return setError(`Use up to ${fmt(Math.min(available, total ?? 0))} from sales.`)
    addPurchase(entry, fromSales)
    onDone()
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        {!held && (
          <>
            <Field id="inv-symbol" label="Symbol">
              <input
                id="inv-symbol"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={20}
                placeholder={usd ? 'AAPL' : kind === 'mutual-fund' ? 'FLEXI-CAP' : 'INFY'}
                value={symbol}
                onChange={e => {
                  setSymbol(e.target.value.toUpperCase())
                  setError('')
                }}
                className={`${fieldClass} uppercase`}
              />
            </Field>
            <Field id="inv-name" label="Name (optional)">
              <input
                id="inv-name"
                autoComplete="off"
                maxLength={60}
                placeholder={existing?.name ?? 'Infosys'}
                value={name}
                onChange={e => setName(e.target.value)}
                className={fieldClass}
              />
            </Field>
          </>
        )}
        <Field id="inv-qty" label={`How many ${unit}`}>
          <input
            id="inv-qty"
            inputMode={kind === 'mutual-fund' ? 'decimal' : 'numeric'}
            autoComplete="off"
            placeholder={kind === 'mutual-fund' ? '12.5' : '10'}
            value={qty}
            onChange={e => {
              setQty(e.target.value)
              setError('')
            }}
            className={`${fieldClass} tabular-nums`}
          />
        </Field>
        <Field id="inv-price" label={`Price per ${kind === 'mutual-fund' ? 'unit' : 'share'} (${usd ? '$' : '₹'})`}>
          <input
            id="inv-price"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            value={price}
            onChange={e => {
              setPrice(e.target.value)
              setError('')
            }}
            className={`${fieldClass} tabular-nums`}
          />
        </Field>
      </div>
      <Field id="inv-date" label="Bought on">
        <input id="inv-date" type="date" max={today} value={date} onChange={e => setDate(e.target.value)} className={fieldClass} />
      </Field>

      <div className="rounded-2xl bg-surface-2 p-4 text-sm" aria-live="polite">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-muted">Total cost</span>
          <span className="text-lg font-semibold tabular-nums">{total === null ? '—' : fmt(total)}</span>
        </p>
        {existing && (
          <p className="mt-2 text-muted">
            Adds to your {qtyFmt.format(existing.quantity)} {existing.quantity === 1 ? unit.slice(0, -1) : unit} of{' '}
            {normalSymbol(existing.symbol)}.
            {newAverage !== null && (
              <>
                {' '}
                Average buy price becomes <span className="font-semibold text-text tabular-nums">{fmt(newAverage)}</span>.
              </>
            )}
          </p>
        )}
        {usd && (
          <p className="mt-2 text-muted">Shown in dollars; rupee totals use 1 USD = {formatINR(Math.round(state.usdInr.rate * 100))}.</p>
        )}
      </div>
      {available > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl bg-surface-2 p-4 text-sm">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="font-medium">Pay with money from sales</span>
              <span className="block text-xs text-muted tabular-nums">{fmt(available)} ready to use</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={useSales}
              onChange={e => {
                setUseSales(e.target.checked)
                setError('')
              }}
              className={`size-5 shrink-0 accent-[var(--color-accent)] ${focusRing}`}
            />
          </label>
          {useSales && (
            <div className="sheet-confirm flex flex-col gap-1.5">
              <label htmlFor="inv-from-sales" className="text-xs font-medium text-muted">
                Amount from sales ({usd ? '$' : '₹'})
              </label>
              <input
                id="inv-from-sales"
                inputMode="decimal"
                autoComplete="off"
                placeholder={(Math.min(total ?? available, available) / 100).toFixed(2)}
                value={fromText}
                onChange={e => {
                  setFromText(e.target.value)
                  setError('')
                }}
                className={`${fieldClass} bg-bg tabular-nums`}
              />
              {total !== null && Number.isFinite(fromSales) && (
                <p className="text-xs text-muted tabular-nums" aria-live="polite">
                  {fmt(fromSales)} from sales · {fmt(Math.max(0, total - fromSales))} new money
                </p>
              )}
            </div>
          )}
        </div>
      )}
      <Actions onDone={onDone} error={error} />
    </form>
  )
}

function FdForm({ onDone }: { onDone: () => void }) {
  const { addFd } = useOrby()
  const today = localToday().toISOString().slice(0, 10)
  const [bank, setBank] = useState('')
  const [amount, setAmount] = useState('')
  const [rate, setRate] = useState('')
  const [start, setStart] = useState(today)
  const [maturity, setMaturity] = useState('')
  const [error, setError] = useState('')

  const parsed = parseRupees(amount)
  const ratePct = /^\d*\.?\d+$/.test(rate.trim()) ? Number(rate.trim()) : NaN
  const entry: FdInput = { bank, principal: parsed.ok ? parsed.paise : 0, ratePct, startDate: start, maturityDate: maturity }
  const estimate = checkFd(entry, today) === null ? maturityValue(toFd('preview', entry)) : null

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!parsed.ok && amount.trim() !== '') return setError(parsed.error)
    const problem = checkFd(entry, today)
    if (problem) return setError(problem)
    addFd(entry)
    onDone()
  }

  const clear = (set: (v: string) => void) => (v: string) => {
    set(v)
    setError('')
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field id="fd-bank" label="Bank">
          <input
            id="fd-bank"
            autoComplete="off"
            maxLength={40}
            placeholder="Axis"
            value={bank}
            onChange={e => clear(setBank)(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <Field id="fd-rate" label="Rate a year (%)">
          <input
            id="fd-rate"
            inputMode="decimal"
            autoComplete="off"
            placeholder="7.1"
            value={rate}
            onChange={e => clear(setRate)(e.target.value)}
            className={`${fieldClass} tabular-nums`}
          />
        </Field>
      </div>
      <Field id="fd-amount" label="Amount deposited (₹)">
        <input
          id="fd-amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="1,00,000"
          value={amount}
          onChange={e => clear(setAmount)(e.target.value)}
          className={`${fieldClass} tabular-nums`}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="fd-start" label="Started">
          <input
            id="fd-start"
            type="date"
            max={today}
            value={start}
            onChange={e => clear(setStart)(e.target.value)}
            className={fieldClass}
          />
        </Field>
        <Field id="fd-maturity" label="Matures">
          <input
            id="fd-maturity"
            type="date"
            min={start}
            value={maturity}
            onChange={e => clear(setMaturity)(e.target.value)}
            className={fieldClass}
          />
        </Field>
      </div>
      <div className="rounded-2xl bg-surface-2 p-4 text-sm" aria-live="polite">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-muted">Maturity value (estimate)</span>
          <span className="text-lg font-semibold tabular-nums">{estimate === null ? '—' : formatINR(estimate)}</span>
        </p>
        <p className="mt-2 text-muted">Interest compounded quarterly. Your net worth counts the deposit at what you put in.</p>
      </div>
      <Actions onDone={onDone} error={error} />
    </form>
  )
}
