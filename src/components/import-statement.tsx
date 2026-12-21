'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { FileUp, ShieldCheck, X } from 'lucide-react'
import { Amount } from '@/components/money'
import { accountOptions, Select } from '@/components/select'
import { CATEGORY_LABEL, EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '@/lib/categories'
import { localToday } from '@/lib/money'
import { isDuplicate, readStatement, type StatementRow } from '@/lib/statement'
import { useOrby } from '@/lib/store'
import { useLinger } from '@/lib/use-linger'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text ${focusRing}`
const FILE_MAX = 5 * 1024 * 1024
const PAGE = 50
const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const options = (type: StatementRow['type']) =>
  (type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(c => ({ value: c, label: CATEGORY_LABEL[c] }))

// Bottom sheet on phones, centred from 768px: pick the account, pick the CSV, check the rows, import.
export function ImportStatementSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const shown = useLinger(open)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
    if (!open && d?.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="import-title"
      className="sheet m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-h-[88dvh] md:max-w-2xl md:rounded-card"
    >
      {shown && <ImportForm onDone={onClose} />}
    </dialog>
  )
}

function ImportForm({ onDone }: { onDone: () => void }) {
  const { state, importTxns } = useOrby()
  const banks = state.accounts.filter(a => a.kind === 'bank')
  const [accountId, setAccountId] = useState(banks[0]?.id ?? state.accounts[0]?.id ?? '')
  const [rows, setRows] = useState<StatementRow[] | null>(null)
  const [chosen, setChosen] = useState<boolean[]>([])
  const [skipped, setSkipped] = useState(0)
  const [past, setPast] = useState(true)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [done, setDone] = useState(0)

  const today = localToday().toISOString().slice(0, 10)
  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > FILE_MAX) return setError('That file is over 5 MB. Export a shorter date range.')
    if (!/\.(csv|txt)$/i.test(file.name))
      return setError('Pick a CSV file. Most banks offer one beside the PDF when you download a statement.')
    const r = readStatement(await file.text(), today)
    if (!r.ok) return setError(r.error)
    setError('')
    setRows(r.rows)
    setSkipped(r.skipped)
    setChosen(r.rows.map(x => !isDuplicate(x, accountId, state.txns)))
    setLimit(PAGE)
  }
  // Another account changes which rows are already in Orby.
  const pickAccount = (id: string) => {
    setAccountId(id)
    if (rows) setChosen(rows.map(x => !isDuplicate(x, id, state.txns)))
  }
  const setCategory = (i: number, c: string) =>
    setRows(rs => rs && rs.map((r, j) => (j === i ? { ...r, category: c as StatementRow['category'] } : r)))

  if (state.accounts.length === 0)
    return (
      <Shell onDone={onDone}>
        <p className="text-sm text-muted">First add the bank account this statement belongs to: its nickname and last 4 digits.</p>
        <Link
          href="/finance/accounts"
          onClick={onDone}
          className="inline-flex h-11 items-center justify-center rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Add an account
        </Link>
      </Shell>
    )

  if (done)
    return (
      <Shell onDone={onDone}>
        <div role="status" className="flex flex-col items-center gap-2 py-6 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-pastel-3 text-on-pastel">
            <ShieldCheck aria-hidden="true" className="size-7" />
          </span>
          <p className="text-lg font-semibold">
            Imported {done} {done === 1 ? 'transaction' : 'transactions'}
          </p>
          <p className="text-sm text-muted">Payments that repeat every month will show up in Subscriptions, ready to add in one tap.</p>
        </div>
        <button type="button" onClick={onDone} className={`rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent ${focusRing}`}>
          Done
        </button>
      </Shell>
    )

  const picked = rows ? rows.filter((_, i) => chosen[i]) : []
  const out = picked.filter(r => r.type === 'expense').reduce((s, r) => s + r.amount, 0)
  const into = picked.filter(r => r.type === 'income').reduce((s, r) => s + r.amount, 0)
  const dupes = rows ? rows.filter(r => isDuplicate(r, accountId, state.txns)).length : 0

  return (
    <Shell onDone={onDone}>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Statement for
        <Select value={accountId} options={accountOptions(state.accounts)} onChange={pickAccount} className={fieldClass} />
      </label>

      <label className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-dashed border-border p-4 transition-colors hover:bg-surface-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-pastel-2 text-on-pastel">
          <FileUp aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold">{rows ? 'Pick another file' : 'Pick a CSV statement'}</span>
          <span className="block text-xs text-muted">Read on this device only. Account numbers are cut to their last 4 digits.</span>
        </span>
        <input type="file" accept=".csv,text/csv,.txt" onChange={read} className="sr-only" />
      </label>

      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>

      {rows && (
        <>
          <div className="rounded-2xl bg-surface-2 p-4 text-sm">
            <p className="font-semibold text-text">
              {picked.length} of {rows.length} ticked · {short(rows.reduce((a, r) => (r.date < a ? r.date : a), rows[0].date))} to{' '}
              {short(rows.reduce((a, r) => (r.date > a ? r.date : a), rows[0].date))}
            </p>
            <p className="mt-0.5 text-muted">
              Out <Amount paise={out} className="font-semibold text-text" /> · in{' '}
              <Amount paise={into} className="font-semibold text-success" />
              {dupes > 0 && ` · ${dupes} already in Orby, left unticked`}
              {skipped > 0 && ` · ${skipped} ${skipped === 1 ? 'line' : 'lines'} without a date or amount skipped`}
            </p>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-medium">This account&rsquo;s balance</legend>
            {[
              { v: true, label: 'Already includes these', hint: 'Kept as history; the balance stays as it is.' },
              { v: false, label: 'Doesn’t include these yet', hint: 'They change the balance, like new entries.' },
            ].map(o => (
              <label
                key={String(o.v)}
                className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface-2 p-3 has-[:checked]:ring-2 has-[:checked]:ring-text"
              >
                <input type="radio" name="past" checked={past === o.v} onChange={() => setPast(o.v)} className="mt-1 accent-current" />
                <span>
                  <span className="block text-sm font-semibold">{o.label}</span>
                  <span className="block text-xs text-muted">{o.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold">Transactions</h3>
            <button
              type="button"
              onClick={() => setChosen(c => c.map(() => picked.length !== rows.length))}
              className={`rounded-pill px-3 py-1.5 text-sm font-medium text-text hover:bg-surface-2 ${focusRing}`}
            >
              {picked.length === rows.length ? 'Untick all' : 'Tick all'}
            </button>
          </div>
          <ul className="-mt-2 flex flex-col divide-y divide-border">
            {rows.slice(0, limit).map((r, i) => (
              <li key={i} className={`flex min-w-0 items-center gap-3 py-2.5 transition-opacity ${chosen[i] ? '' : 'opacity-55'}`}>
                <input
                  type="checkbox"
                  checked={chosen[i] ?? false}
                  onChange={e => setChosen(c => c.map((v, j) => (j === i ? e.target.checked : v)))}
                  aria-label={`Import ${r.note || 'this entry'} on ${short(r.date)}`}
                  className="size-5 shrink-0 accent-current"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex min-w-0 items-baseline justify-between gap-3">
                    <p className="truncate text-sm font-medium text-text">{r.note || 'No description'}</p>
                    <Amount
                      paise={r.amount}
                      className={`shrink-0 text-sm font-semibold whitespace-nowrap ${r.type === 'income' ? 'text-success' : 'text-text'}`}
                    />
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-3">
                    <p className="text-xs text-muted">
                      {short(r.date)} · {r.type === 'income' ? 'in' : 'out'}
                    </p>
                    <Select
                      value={r.category}
                      options={options(r.type)}
                      onChange={c => setCategory(i, c)}
                      className={`w-36 shrink-0 rounded-pill bg-surface-2 px-3 py-1 text-xs font-medium text-text ${focusRing}`}
                    />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {rows.length > limit && (
            <button
              type="button"
              onClick={() => setLimit(l => l + PAGE * 4)}
              className={`self-center rounded-pill bg-surface-2 px-4 py-2 text-sm font-medium ${focusRing}`}
            >
              Show {Math.min(PAGE * 4, rows.length - limit)} more
            </button>
          )}

          <div className="sticky bottom-0 -mx-6 -mb-6 flex gap-3 bg-surface/90 px-6 pt-3 pb-6 backdrop-blur">
            <button type="button" onClick={onDone} className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold ${focusRing}`}>
              Cancel
            </button>
            <button
              type="button"
              disabled={picked.length === 0}
              onClick={() => setDone(importTxns(accountId, picked, past))}
              className={`flex-1 rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent disabled:opacity-40 ${focusRing}`}
            >
              Import {picked.length}
            </button>
          </div>
        </>
      )}
    </Shell>
  )
}

function Shell({ onDone, children }: { onDone: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5 p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="import-title" className="text-xl font-semibold">
            Import a statement
          </h2>
          <p className="mt-0.5 text-sm text-muted">Download a CSV from your bank&rsquo;s app or net banking, then pick it here.</p>
        </div>
        <button
          type="button"
          onClick={onDone}
          className={`grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 ${focusRing}`}
        >
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">Close</span>
        </button>
      </div>
      {children}
    </div>
  )
}
