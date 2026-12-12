'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { CATEGORY_LABEL, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/categories'
import { accountBalance, formatINR, localToday, parseRupees, wouldOverdraw } from '@/lib/money'
import { useOrby } from '@/lib/store'
import type { Category } from '@/lib/types'

export type EntryKind = 'expense' | 'income'

type FieldName = 'amount' | 'litres' | 'date' | 'account'
const FIELD_ORDER: FieldName[] = ['amount', 'litres', 'date', 'account']

// Native modal dialog: the browser traps focus inside, makes the page behind inert, closes on Escape
// and returns focus to whatever opened it. Bottom sheet on phones, centred dialog from md.
export function AddExpenseSheet({ kind, onClose }: { kind: EntryKind | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const kindRef = useRef(kind)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    kindRef.current = kind
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    if (kind && !d.open) {
      d.showModal()
      d.querySelector<HTMLInputElement>('input[name="amount"]')?.focus()
    }
    if (!kind && d.open) d.close()
  }, [kind])

  // Escape and the native close both come through here. Closing from state also fires it, so ignore that.
  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    const onNativeClose = () => {
      if (kindRef.current) onCloseRef.current()
    }
    d.addEventListener('close', onNativeClose)
    return () => d.removeEventListener('close', onNativeClose)
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="entry-title"
      className="m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-lg md:rounded-card"
    >
      {kind && <EntryForm key={kind} kind={kind} onDone={() => onClose()} />}
    </dialog>
  )
}

function EntryForm({ kind, onDone }: { kind: EntryKind; onDone: () => void }) {
  const { state, addExpense, addIncome } = useOrby()
  const formRef = useRef<HTMLFormElement>(null)
  const categories: Category[] = kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES
  const today = localToday().toISOString().slice(0, 10)
  const lastAccountFor = (c: Category) => state.lastAccountByCategory[c] ?? state.accounts[0]?.id ?? ''

  const [category, setCategory] = useState<Category>(categories[0])
  const [accountId, setAccountId] = useState(() => lastAccountFor(categories[0]))
  const [accountTouched, setAccountTouched] = useState(false)
  const [amount, setAmount] = useState('')
  const [litres, setLitres] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today)
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})

  const parsed = parseRupees(amount)
  const account = state.accounts.find(a => a.id === accountId)
  const balance = account ? accountBalance(account, state.txns) : 0
  const overdraw = kind === 'expense' && parsed.ok && account !== undefined && wouldOverdraw(account, state.txns, parsed.paise)
  const isPetrol = kind === 'expense' && category === 'petrol'

  // The last account used for a category is pre-selected, until the user picks one themselves.
  function pickCategory(c: Category) {
    setCategory(c)
    if (!accountTouched) setAccountId(lastAccountFor(c))
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const next: Partial<Record<FieldName, string>> = {}
    if (!parsed.ok) next.amount = parsed.error
    const litreText = litres.trim()
    if (isPetrol && litreText !== '' && (!/^\d+(\.\d{1,2})?$/.test(litreText) || Number(litreText) <= 0)) {
      next.litres = 'Enter litres as a number, like 4.76.'
    }
    if (!date || date > today) next.date = 'Pick today or an earlier date.'
    if (!account) next.account = kind === 'expense' ? 'Choose the account that pays.' : 'Choose the account this goes into.'

    setErrors(next)
    const firstInvalid = FIELD_ORDER.find(f => next[f] !== undefined)
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }
    if (!parsed.ok || !account) return

    if (kind === 'expense') {
      addExpense({
        amount: parsed.paise,
        category,
        accountId: account.id,
        note: note.trim() || undefined,
        litres: isPetrol && litreText !== '' ? Number(litreText) : undefined,
        date,
      })
    } else {
      addIncome({ amount: parsed.paise, category: category as 'salary' | 'extra-income', accountId: account.id, date })
    }
    onDone()
  }

  const fieldClass =
    'w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent aria-invalid:outline-2 aria-invalid:outline-danger'
  const errorClass = 'text-sm text-danger'

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="entry-title" className="text-xl font-semibold">
          {kind === 'expense' ? 'Add expense' : 'Add income'}
        </h2>
        <button
          type="button"
          aria-label="Close"
          onClick={onDone}
          className="grid size-11 place-items-center rounded-pill bg-surface-2 text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="entry-amount" className="text-sm font-medium">
          Amount (₹)
        </label>
        <input
          id="entry-amount"
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={amount}
          onChange={e => {
            setAmount(e.target.value)
            setErrors(prev => ({ ...prev, amount: undefined }))
          }}
          aria-invalid={errors.amount ? true : undefined}
          aria-describedby={errors.amount ? 'entry-amount-error' : undefined}
          className={`${fieldClass} text-2xl font-semibold tabular-nums`}
        />
        {errors.amount && (
          <p id="entry-amount-error" className={errorClass}>
            {errors.amount}
          </p>
        )}
      </div>

      <div role="group" aria-labelledby="entry-category-label" className="flex flex-col gap-2">
        <span id="entry-category-label" className="text-sm font-medium">
          Category
        </span>
        <div className="flex flex-wrap gap-2">
          {categories.map(c => (
            <button
              key={c}
              type="button"
              aria-pressed={c === category}
              onClick={() => pickCategory(c)}
              className={`rounded-pill px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                c === category ? 'bg-accent text-on-accent' : 'bg-surface-2 text-text'
              }`}
            >
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
      </div>

      {isPetrol && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="entry-litres" className="text-sm font-medium">
            Litres (optional)
          </label>
          <input
            id="entry-litres"
            name="litres"
            inputMode="decimal"
            autoComplete="off"
            placeholder="4.76"
            value={litres}
            onChange={e => {
              setLitres(e.target.value)
              setErrors(prev => ({ ...prev, litres: undefined }))
            }}
            aria-invalid={errors.litres ? true : undefined}
            aria-describedby={errors.litres ? 'entry-litres-error' : undefined}
            className={fieldClass}
          />
          {errors.litres && (
            <p id="entry-litres-error" className={errorClass}>
              {errors.litres}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="entry-account" className="text-sm font-medium">
          {kind === 'expense' ? 'Pay from' : 'Into'}
        </label>
        <select
          id="entry-account"
          name="account"
          value={accountId}
          onChange={e => {
            setAccountId(e.target.value)
            setAccountTouched(true)
            setErrors(prev => ({ ...prev, account: undefined }))
          }}
          aria-invalid={errors.account ? true : undefined}
          aria-describedby={errors.account ? 'entry-account-error' : undefined}
          className={fieldClass}
        >
          {state.accounts.map(a => (
            <option key={a.id} value={a.id}>
              {a.nickname}
              {a.last4 ? ` (•••• ${a.last4})` : ''}
            </option>
          ))}
        </select>
        {errors.account && (
          <p id="entry-account-error" className={errorClass}>
            {errors.account}
          </p>
        )}
      </div>

      {overdraw && account && (
        <p role="status" className="flex gap-2 rounded-2xl bg-surface-2 p-3 text-sm text-warning">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {account.nickname} has {formatINR(balance)}. This payment is more than that, so the balance will go below zero.
          </span>
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="entry-date" className="text-sm font-medium">
          Date
        </label>
        <input
          id="entry-date"
          name="date"
          type="date"
          max={today}
          value={date}
          onChange={e => {
            setDate(e.target.value)
            setErrors(prev => ({ ...prev, date: undefined }))
          }}
          aria-invalid={errors.date ? true : undefined}
          aria-describedby={errors.date ? 'entry-date-error' : undefined}
          className={fieldClass}
        />
        {errors.date && (
          <p id="entry-date-error" className={errorClass}>
            {errors.date}
          </p>
        )}
      </div>

      {kind === 'expense' && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="entry-note" className="text-sm font-medium">
            Note (optional)
          </label>
          <input
            id="entry-note"
            name="note"
            autoComplete="off"
            maxLength={80}
            value={note}
            onChange={e => setNote(e.target.value)}
            className={fieldClass}
          />
        </div>
      )}

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onDone}
          className="flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="flex-1 rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {overdraw ? 'Save anyway' : 'Save'}
        </button>
      </div>
    </form>
  )
}
