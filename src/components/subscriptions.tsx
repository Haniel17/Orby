'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { BellRing, ChevronRight, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { Amount } from '@/components/money'
import { accountOptions, Select } from '@/components/select'
import { formatINR, localToday, parseRupees } from '@/lib/money'
import { useOrby } from '@/lib/store'
import { billsWhen, checkSubscription, DEFAULT_REMIND_DAYS, findRepeats, REMIND_CHOICES, subscriptionReminders } from '@/lib/subscriptions'
import { useLinger } from '@/lib/use-linger'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing}`
const remindLabel = (d: number) => (d === 0 ? 'On the billing day' : `${d} ${d === 1 ? 'day' : 'days'} before`)
const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

// Subscriptions billing soon and not yet paid. Shown on Home, Finance and Subscriptions; nothing when none are due.
export function SubscriptionReminders({ link = true }: { link?: boolean }) {
  const { state } = useOrby()
  const due = subscriptionReminders(state, localToday())
  if (due.length === 0) return null
  const body = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
        <BellRing aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-text">
          {due.length === 1 ? 'Subscription billing soon' : `${due.length} subscriptions billing soon`}
        </p>
        <ul className="text-xs text-muted">
          {due.slice(0, 3).map(r => (
            <li key={r.id} className="truncate">
              {r.name} {billsWhen(r.daysLeft)} · {formatINR(r.amount)}
            </li>
          ))}
        </ul>
      </div>
      {link && <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted" />}
    </>
  )
  const box = 'flex min-w-0 items-center gap-3 rounded-card bg-surface p-4'
  return link ? (
    <Link href="/finance/subscriptions" className={`${box} transition-colors hover:bg-surface-2 ${focusRing}`}>
      {body}
    </Link>
  ) : (
    <div role="status" className={box}>
      {body}
    </div>
  )
}

// Every subscription with its billing day and reminder, and the way to add or remove one.
export function SubscriptionList() {
  const { state, removeCommitment } = useOrby()
  const [adding, setAdding] = useState(false)
  const subs = state.commitments.filter(c => c.group === 'subscriptions')
  return (
    <section aria-labelledby="subs-heading" className="min-w-0 rounded-card bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="subs-heading" className="text-lg font-semibold text-text">
          Your subscriptions
        </h2>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={`inline-flex h-10 items-center gap-1.5 rounded-pill bg-accent px-4 text-sm font-semibold text-on-accent ${focusRing}`}
        >
          <Plus aria-hidden="true" className="size-4" />
          Add
        </button>
      </div>
      {subs.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No subscriptions yet. Add one to be reminded before it bills.</p>
      ) : (
        <ul className="mt-2 flex flex-col divide-y divide-border">
          {subs.map(c => (
            <li key={c.id} className="flex min-w-0 items-center gap-3 py-3.5">
              <div className="min-w-0 flex-1">
                <p translate="no" className="truncate text-sm font-semibold text-text">
                  {c.name}
                </p>
                <p className="text-xs text-muted">
                  Bills on the {ordinal(c.dueDay)} · reminder {remindLabel(c.remindDays ?? DEFAULT_REMIND_DAYS).toLowerCase()}
                </p>
              </div>
              <Amount paise={c.amount} className="shrink-0 text-sm font-semibold whitespace-nowrap text-text" />
              <button
                type="button"
                onClick={() => window.confirm(`Remove ${c.name}? Payments already recorded stay.`) && removeCommitment(c.id)}
                className={`grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger ${focusRing}`}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                <span className="sr-only">Remove {c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddSubscriptionSheet open={adding} onClose={() => setAdding(false)} />
    </section>
  )
}

const monthName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })

// Payments that come back every month, found in the spending, offered as subscriptions in one tap. Nothing when none.
export function RepeatSuggestions() {
  const { state, addSubscription, ignoreRepeat } = useOrby()
  const found = findRepeats(state, localToday().toISOString().slice(0, 10))
  if (found.length === 0) return null
  return (
    <section aria-labelledby="repeats-heading" className="min-w-0 rounded-card bg-surface p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-pastel-3 text-on-pastel">
          <Sparkles aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 id="repeats-heading" className="text-lg leading-tight font-semibold text-text">
            Found in your spending
          </h2>
          <p className="text-sm text-muted">These come back every month. Add them to be reminded before they bill.</p>
        </div>
      </div>
      <ul className="mt-3 flex flex-col divide-y divide-border">
        {found.map(r => (
          <li key={r.key} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
            <div className="min-w-48 flex-1">
              <p translate="no" className="truncate text-sm font-semibold text-text">
                {r.name}
              </p>
              <p className="text-xs text-muted">
                {formatINR(r.amount)} every month since {monthName(r.since)} · {r.times} payments
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => ignoreRepeat(r.key)}
                className={`h-9 rounded-pill bg-surface-2 px-3.5 text-sm font-medium text-text hover:bg-bg ${focusRing}`}
              >
                Not one<span className="sr-only">: {r.name}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  addSubscription({
                    name: r.name,
                    amount: r.amount,
                    nextBilling: r.nextBilling,
                    accountId: r.accountId,
                    remindDays: DEFAULT_REMIND_DAYS,
                  })
                }
                className={`inline-flex h-9 items-center gap-1 rounded-pill bg-accent px-3.5 text-sm font-semibold text-on-accent ${focusRing}`}
              >
                <Plus aria-hidden="true" className="size-4" />
                Add<span className="sr-only"> {r.name}</span>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function AddSubscriptionSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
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
      aria-labelledby="sub-title"
      className="sheet m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-lg md:rounded-card"
    >
      {shown && <SubscriptionForm onDone={onClose} />}
    </dialog>
  )
}

function SubscriptionForm({ onDone }: { onDone: () => void }) {
  const { state, addSubscription } = useOrby()
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [nextBilling, setNextBilling] = useState(localToday().toISOString().slice(0, 10))
  const [accountId, setAccountId] = useState(state.accounts[0]?.id ?? '')
  const [remindDays, setRemindDays] = useState<number>(DEFAULT_REMIND_DAYS)
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = parseRupees(amount)
    if (!parsed.ok) return setError(parsed.error)
    const entry = { name, amount: parsed.paise, nextBilling, accountId, remindDays }
    const problem =
      state.accounts.length === 0
        ? 'Add an account first, in Finance › Accounts.'
        : checkSubscription(
            entry,
            state.accounts.map(a => a.id),
          )
    if (problem) return setError(problem)
    addSubscription(entry)
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="sub-title" className="text-xl font-semibold">
          Add subscription
        </h2>
        <button type="button" onClick={onDone} className={`grid size-10 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only">Close</span>
        </button>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Name
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Netflix" maxLength={60} className={fieldClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          Each month (₹)
          <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="649" className={fieldClass} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          Next billing date
          <input type="date" value={nextBilling} onChange={e => setNextBilling(e.target.value)} className={fieldClass} />
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Paid from
        <Select value={accountId} options={accountOptions(state.accounts)} onChange={setAccountId} className={fieldClass} />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Remind me</legend>
        <div className="flex flex-wrap gap-2">
          {REMIND_CHOICES.map(d => (
            <button
              key={d}
              type="button"
              aria-pressed={remindDays === d}
              onClick={() => setRemindDays(d)}
              className={`h-10 rounded-pill px-4 text-sm font-medium transition-colors ${focusRing} ${
                remindDays === d ? 'bg-text text-bg' : 'bg-surface-2 text-text hover:bg-bg'
              }`}
            >
              {remindLabel(d)}
            </button>
          ))}
        </div>
      </fieldset>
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
    </form>
  )
}
