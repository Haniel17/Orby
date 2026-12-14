'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Check, Search, X } from 'lucide-react'
import { BankBadge, shortBankName } from '@/components/bank-badge'
import { checkAccountInput, NICKNAME_MAX, type AccountError } from '@/lib/accounts'
import { BANKS, bankByCode } from '@/lib/banks'
import { parseRupees } from '@/lib/money'
import { useOrby } from '@/lib/store'
import { useLinger } from '@/lib/use-linger'

// The banks most people in India use, with the names they call them by.
const POPULAR = [
  ['sbin', 'SBI'],
  ['hdfc', 'HDFC'],
  ['icic', 'ICICI'],
  ['utib', 'Axis'],
  ['kkbk', 'Kotak'],
  ['punb', 'PNB'],
  ['barb', 'BoB'],
  ['idfb', 'IDFC First'],
] as const
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing}`

// Native modal dialog, as the other add sheets: a bottom sheet on phones, centred from md.
export function AddAccountSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const shown = useLinger(open)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  useEffect(() => {
    const d = ref.current
    if (!d) return
    const onNativeClose = () => onCloseRef.current()
    d.addEventListener('close', onNativeClose)
    return () => d.removeEventListener('close', onNativeClose)
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="add-account-title"
      className="sheet m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-lg md:rounded-card"
    >
      {shown && <AccountForm onDone={onClose} />}
    </dialog>
  )
}

function AccountForm({ onDone }: { onDone: () => void }) {
  const { addAccount } = useOrby()
  const [kind, setKind] = useState<'bank' | 'cash'>('bank')
  const [bank, setBank] = useState<string | undefined>()
  const [query, setQuery] = useState('')
  const [nickname, setNickname] = useState('')
  const [last4, setLast4] = useState('')
  const [balance, setBalance] = useState('')
  const [error, setError] = useState<AccountError | { field: 'openingBalance'; message: string } | null>(null)

  const q = query.trim().toLowerCase()
  const matches = useMemo(() => (q ? BANKS.filter(b => b.name.toLowerCase().includes(q) || b.code === q) : BANKS), [q])
  const picked = bankByCode(bank)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    let openingBalance = 0
    if (balance.trim() !== '') {
      const p = parseRupees(balance, true)
      if (!p.ok) return setError({ field: 'openingBalance', message: p.error })
      openingBalance = p.paise
    }
    const input = { kind, bank: kind === 'bank' ? bank : undefined, nickname, last4: kind === 'bank' ? last4 : undefined, openingBalance }
    const problem = checkAccountInput(input)
    if (problem) return setError(problem)
    addAccount(input)
    onDone()
  }

  const errorFor = (f: AccountError['field']) =>
    error?.field === f ? (
      <p id={`acc-${f}-error`} role="alert" className="text-sm text-danger">
        {error.message}
      </p>
    ) : null

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-3">
        <h2 id="add-account-title" className="text-xl font-semibold">
          Add a card
        </h2>
        <button type="button" onClick={onDone} className={`grid size-10 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">Close</span>
        </button>
      </div>

      {/* What the new card will look like, updated as the form is filled in. */}
      <div aria-hidden="true" className="flex items-center gap-3 rounded-2xl bg-pastel-2 p-4 text-on-pastel">
        <BankBadge bank={bank} kind={kind} className="size-11" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{nickname.trim() || (kind === 'cash' ? 'Wallet' : 'Your card')}</p>
          <p className="truncate text-xs font-medium opacity-75">
            {kind === 'cash' ? 'Cash' : picked ? shortBankName(picked.name) : 'Choose your bank'}
          </p>
        </div>
        {kind === 'bank' && <p className="text-sm font-medium tracking-[0.2em]">•••• {last4.padEnd(4, '·')}</p>}
      </div>

      <div role="group" aria-label="Type" className="grid grid-cols-2 gap-2">
        {(['bank', 'cash'] as const).map(k => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={`h-11 rounded-pill px-3 text-sm font-medium transition-colors ${focusRing} ${
              kind === k ? 'bg-text text-bg' : 'bg-surface-2 text-text hover:bg-bg'
            }`}
          >
            {k === 'bank' ? 'Bank account' : 'Cash'}
          </button>
        ))}
      </div>

      {kind === 'bank' && (
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-1.5 text-sm font-medium">Bank</legend>
          <div className="grid grid-cols-4 gap-2">
            {POPULAR.map(([code, short]) => {
              const b = bankByCode(code)!
              const on = bank === code
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={on}
                  aria-label={b.name}
                  onClick={() => setBank(code)}
                  className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl p-2 text-center transition-colors ${focusRing} ${
                    on ? 'bg-text text-bg' : 'bg-surface-2 hover:bg-bg'
                  }`}
                >
                  <BankBadge bank={code} kind="bank" className="size-9" />
                  <span className="w-full truncate text-[0.6875rem] leading-tight font-medium">{short}</span>
                </button>
              )
            })}
          </div>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search all banks"
              aria-label="Search all banks"
              className={`${fieldClass} pl-10`}
            />
          </div>
          <ul aria-label="Banks" className="max-h-52 overflow-y-auto overscroll-contain rounded-2xl bg-surface-2 p-1">
            {matches.map(b => {
              const on = bank === b.code
              return (
                <li key={b.code}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setBank(b.code)}
                    className={`flex w-full min-w-0 items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors ${focusRing} ${
                      on ? 'bg-surface font-semibold' : 'hover:bg-surface/60'
                    }`}
                  >
                    <BankBadge bank={b.code} kind="bank" className="size-8 rounded-lg" />
                    <span className="min-w-0 flex-1 truncate">{shortBankName(b.name)}</span>
                    {on && <Check aria-hidden="true" className="size-4 shrink-0" />}
                  </button>
                </li>
              )
            })}
            {matches.length === 0 && <li className="px-3 py-4 text-sm text-muted">No bank matches “{query.trim()}”.</li>}
          </ul>
          {errorFor('bank')}
        </fieldset>
      )}

      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor="acc-nickname" className="text-sm font-medium">
          Name
        </label>
        <input
          id="acc-nickname"
          value={nickname}
          maxLength={NICKNAME_MAX}
          onChange={e => setNickname(e.target.value)}
          placeholder={kind === 'cash' ? 'Wallet' : 'Salary, Everyday, Savings…'}
          aria-invalid={error?.field === 'nickname'}
          aria-describedby={error?.field === 'nickname' ? 'acc-nickname-error' : undefined}
          className={fieldClass}
        />
        {errorFor('nickname')}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {kind === 'bank' && (
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="acc-last4" className="text-sm font-medium">
              Last 4 digits <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="acc-last4"
              value={last4}
              onChange={e => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="4821"
              aria-invalid={error?.field === 'last4'}
              aria-describedby="acc-last4-hint"
              className={`${fieldClass} tracking-[0.2em]`}
            />
            <p id="acc-last4-hint" className="text-xs text-muted">
              Only the last 4. Orby never asks for the full number.
            </p>
            {errorFor('last4')}
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="acc-balance" className="text-sm font-medium">
            Balance now <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="acc-balance"
            value={balance}
            onChange={e => setBalance(e.target.value)}
            inputMode="decimal"
            placeholder="₹0"
            aria-invalid={error?.field === 'openingBalance'}
            aria-describedby={error?.field === 'openingBalance' ? 'acc-openingBalance-error' : undefined}
            className={fieldClass}
          />
          {errorFor('openingBalance')}
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onDone}
          className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold text-text ${focusRing}`}
        >
          Cancel
        </button>
        <button type="submit" className={`flex-1 rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent ${focusRing}`}>
          Add card
        </button>
      </div>
    </form>
  )
}
