'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { AlertTriangle, MessageSquareText, ScanLine, X } from 'lucide-react'
import { accountOptions, Select } from '@/components/select'
import { CATEGORY_LABEL, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/categories'
import { accountBalance, formatINR, localToday, parseRupees, wouldOverdraw } from '@/lib/money'
import { readPhoto } from '@/lib/ocr'
import { readReceipt } from '@/lib/receipt'
import { useOrby } from '@/lib/store'
import type { Category } from '@/lib/types'
import { useLinger } from '@/lib/use-linger'

export type EntryKind = 'expense' | 'income' | 'transfer'

type FieldName = 'amount' | 'litres' | 'date' | 'account'
const FIELD_ORDER: FieldName[] = ['amount', 'litres', 'date', 'account']

// Native modal dialog: the browser traps focus inside, makes the page behind inert, closes on Escape
// and returns focus to whatever opened it. Bottom sheet on phones, centred dialog from md.
// `accountId` preselects the account, as when the sheet opens from tapping one of the cards.
export function AddExpenseSheet({ kind, accountId, onClose }: { kind: EntryKind | null; accountId?: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  // What the sheet shows, kept through its closing slide.
  const shownKind = useLinger(kind)
  const shownAccount = useLinger(accountId)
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
      className="sheet m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-lg md:rounded-card"
    >
      {shownKind === 'transfer' && (
        <TransferForm key={`transfer-${shownAccount ?? ''}`} fromAccount={shownAccount} onDone={() => onClose()} />
      )}
      {(shownKind === 'expense' || shownKind === 'income') && (
        <EntryForm key={`${shownKind}-${shownAccount ?? ''}`} kind={shownKind} preset={shownAccount} onDone={() => onClose()} />
      )}
    </dialog>
  )
}

function EntryForm({ kind, preset, onDone }: { kind: 'expense' | 'income'; preset?: string; onDone: () => void }) {
  const { state, addExpense, addIncome } = useOrby()
  const formRef = useRef<HTMLFormElement>(null)
  const categories: Category[] = kind === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES
  const today = localToday().toISOString().slice(0, 10)
  const lastAccountFor = (c: Category) => state.lastAccountByCategory[c] ?? state.accounts[0]?.id ?? ''

  const [category, setCategory] = useState<Category>(categories[0])
  const presetOk = preset !== undefined && state.accounts.some(a => a.id === preset)
  const [accountId, setAccountId] = useState(() => (presetOk ? preset : lastAccountFor(categories[0])))
  // A card the user tapped stays chosen when the category changes.
  const [accountTouched, setAccountTouched] = useState(presetOk)
  const [amount, setAmount] = useState('')
  const [litres, setLitres] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today)
  // An earlier date is history the balance already holds, unless the user says otherwise.
  const [pastOn, setPastOn] = useState(true)
  const past = pastOn && date < today
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})

  const parsed = parseRupees(amount)
  const account = state.accounts.find(a => a.id === accountId)
  const balance = account ? accountBalance(account, state.txns) : 0
  const overdraw = !past && kind === 'expense' && parsed.ok && account !== undefined && wouldOverdraw(account, state.txns, parsed.paise)
  const isPetrol = kind === 'expense' && category === 'petrol'

  // The last account used for a category is pre-selected, until the user picks one themselves.
  function pickCategory(c: Category) {
    setCategory(c)
    if (!accountTouched) setAccountId(lastAccountFor(c))
  }

  const [scan, setScan] = useState('')
  const [scanning, setScanning] = useState(false)
  async function scanReceipt(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setScanning(true)
    setScan('Reading the receipt on this device…')
    try {
      const found = readReceipt(await readPhoto(file, p => setScan(`Reading the receipt on this device… ${Math.round(p * 100)}%`)), today)
      if (found.amount) setAmount(String(found.amount / 100))
      if (found.date) setDate(found.date)
      if (found.note) setNote(found.note)
      if (found.category) pickCategory(found.category)
      setErrors({})
      setScan(
        found.amount
          ? 'Filled in from the receipt. Check it before you save.'
          : 'Couldn’t find the total. Type it in, or try a sharper photo.',
      )
    } catch {
      setScan('Couldn’t read that photo. Try another, or type the amount in.')
    }
    setScanning(false)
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
        past,
      })
    } else {
      addIncome({ amount: parsed.paise, category: category as 'salary' | 'extra-income', accountId: account.id, date, past })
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

      {kind === 'expense' && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <label
              className={`flex min-h-11 items-center justify-center gap-2 rounded-pill bg-surface-2 px-3 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${scanning ? 'opacity-60' : 'cursor-pointer'}`}
            >
              <ScanLine aria-hidden="true" className="size-4 shrink-0" />
              Scan receipt
              <input type="file" accept="image/*" disabled={scanning} onChange={scanReceipt} className="sr-only" />
            </label>
            <Link
              href="?add=import"
              replace
              scroll={false}
              className="flex min-h-11 items-center justify-center gap-2 rounded-pill bg-surface-2 px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <MessageSquareText aria-hidden="true" className="size-4 shrink-0" />
              Bank message
            </Link>
          </div>
          <p role="status" className="text-sm text-muted empty:hidden">
            {scan}
          </p>
        </div>
      )}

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
        <Select
          id="entry-account"
          value={accountId}
          options={accountOptions(state.accounts)}
          onChange={v => {
            setAccountId(v)
            setAccountTouched(true)
            setErrors(prev => ({ ...prev, account: undefined }))
          }}
          invalid={!!errors.account}
          describedBy={errors.account ? 'entry-account-error' : undefined}
          className={fieldClass}
        />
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
        {date < today && <PastToggle id="entry-past" checked={pastOn} onChange={setPastOn} />}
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

type TransferField = 'amount' | 'from' | 'to' | 'date'
const TRANSFER_ORDER: TransferField[] = ['amount', 'from', 'to', 'date']

// Money moved between two of the user's own accounts. Not income or spending.
function TransferForm({ fromAccount, onDone }: { fromAccount?: string; onDone: () => void }) {
  const { state, addTransfer } = useOrby()
  const formRef = useRef<HTMLFormElement>(null)
  const today = localToday().toISOString().slice(0, 10)
  const start = state.accounts.find(a => a.id === fromAccount) ?? state.accounts[0]
  const [fromId, setFromId] = useState(() => start?.id ?? '')
  const [toId, setToId] = useState(() => state.accounts.find(a => a.id !== start?.id)?.id ?? start?.id ?? '')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today)
  // An earlier date is history the balance already holds, unless the user says otherwise.
  const [pastOn, setPastOn] = useState(true)
  const past = pastOn && date < today
  const [errors, setErrors] = useState<Partial<Record<TransferField, string>>>({})

  const parsed = parseRupees(amount)
  const from = state.accounts.find(a => a.id === fromId)
  const balance = from ? accountBalance(from, state.txns) : 0
  const overdraw = !past && parsed.ok && from !== undefined && wouldOverdraw(from, state.txns, parsed.paise)

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const next: Partial<Record<TransferField, string>> = {}
    if (!parsed.ok) next.amount = parsed.error
    if (!from) next.from = 'Choose the account to move money from.'
    if (!state.accounts.some(a => a.id === toId)) next.to = 'Choose the account to move money to.'
    else if (toId === fromId) next.to = 'Choose two different accounts.'
    if (!date || date > today) next.date = 'Pick today or an earlier date.'

    setErrors(next)
    const firstInvalid = TRANSFER_ORDER.find(f => next[f] !== undefined)
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }
    if (!parsed.ok || !from) return
    addTransfer({ amount: parsed.paise, fromId, toId, note: note.trim() || undefined, date, past })
    onDone()
  }

  const fieldClass =
    'w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
  const errorClass = 'text-sm text-danger'

  return (
    <form ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="entry-title" className="text-xl font-semibold">
          Transfer money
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
        <label htmlFor="transfer-amount" className="text-sm font-medium">
          Amount (₹)
        </label>
        <input
          id="transfer-amount"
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
          aria-describedby={errors.amount ? 'transfer-amount-error' : undefined}
          className={`${fieldClass} text-2xl font-semibold tabular-nums`}
        />
        {errors.amount && (
          <p id="transfer-amount-error" className={errorClass}>
            {errors.amount}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="transfer-from" className="text-sm font-medium">
          From
        </label>
        <Select
          id="transfer-from"
          value={fromId}
          options={accountOptions(state.accounts)}
          onChange={v => {
            setFromId(v)
            setErrors(prev => ({ ...prev, from: undefined, to: undefined }))
          }}
          invalid={!!errors.from}
          describedBy={errors.from ? 'transfer-from-error' : undefined}
          className={fieldClass}
        />
        {errors.from && (
          <p id="transfer-from-error" className={errorClass}>
            {errors.from}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="transfer-to" className="text-sm font-medium">
          To
        </label>
        <Select
          id="transfer-to"
          value={toId}
          options={accountOptions(state.accounts)}
          onChange={v => {
            setToId(v)
            setErrors(prev => ({ ...prev, to: undefined }))
          }}
          invalid={!!errors.to}
          describedBy={errors.to ? 'transfer-to-error' : undefined}
          className={fieldClass}
        />
        {errors.to && (
          <p id="transfer-to-error" className={errorClass}>
            {errors.to}
          </p>
        )}
      </div>

      {overdraw && from && (
        <p role="status" className="flex gap-2 rounded-2xl bg-surface-2 p-3 text-sm text-warning">
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            {from.nickname} has {formatINR(balance)}. This transfer is more than that, so the balance will go below zero.
          </span>
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="transfer-date" className="text-sm font-medium">
          Date
        </label>
        <input
          id="transfer-date"
          name="date"
          type="date"
          max={today}
          value={date}
          onChange={e => {
            setDate(e.target.value)
            setErrors(prev => ({ ...prev, date: undefined }))
          }}
          aria-invalid={errors.date ? true : undefined}
          aria-describedby={errors.date ? 'transfer-date-error' : undefined}
          className={fieldClass}
        />
        {errors.date && (
          <p id="transfer-date-error" className={errorClass}>
            {errors.date}
          </p>
        )}
        {date < today && <PastToggle id="transfer-past" checked={pastOn} onChange={setPastOn} />}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="transfer-note" className="text-sm font-medium">
          Note (optional)
        </label>
        <input
          id="transfer-note"
          name="note"
          autoComplete="off"
          maxLength={80}
          value={note}
          onChange={e => setNote(e.target.value)}
          className={fieldClass}
        />
      </div>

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

// For an older entry: record it for history without moving today's balance, which already holds it.
function PastToggle({ id, checked, onChange }: { id: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <label
      htmlFor={id}
      className="mt-1 flex cursor-pointer items-start gap-3 rounded-2xl bg-surface-2 px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent"
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-current"
      />
      <span className="flex flex-col">
        <span className="text-sm font-medium text-text">Past entry: already in my balance</span>
        <span className="text-xs text-muted">
          Shows in your history and spending, but leaves today&apos;s balance and net worth as they are. Turn off to count it now.
        </span>
      </span>
    </label>
  )
}
