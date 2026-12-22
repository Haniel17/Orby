'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, Check, Pencil, Plus, Send, Trash2, UserPlus, Users, X } from 'lucide-react'
import { PageTitle } from '@/components/finance-pages'
import { Amount } from '@/components/money'
import { initials } from '@/components/avatar'
import { formatINR, localToday, parseRupees } from '@/lib/money'
import { balances, checkBill, checkFriend, emptyBook, equalShares, isUpi, ME, totals, upiLink, type Friend } from '@/lib/split'
import { useOrby } from '@/lib/store'
import { useLinger } from '@/lib/use-linger'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing}`
const pill = `inline-flex h-11 items-center justify-center gap-1.5 rounded-pill px-5 text-sm font-semibold transition-[scale,background-color] active:scale-[0.97] ${focusRing}`
const TONES = ['bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']
const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const todayISO = () => localToday().toISOString().slice(0, 10)

type Open = { kind: 'bill' } | { kind: 'friend'; friend?: Friend } | { kind: 'settle'; friend: Friend } | null

export function SplitScreen() {
  const { state, removeSplit, removeSettlement } = useOrby()
  const book = state.split ?? emptyBook()
  const owed = balances(book)
  const { owedToMe, iOwe } = totals(book)
  const [open, setOpen] = useState<Open>(null)
  const name = (id: string) => (id === ME ? 'You' : (book.friends.find(f => f.id === id)?.name ?? 'A removed friend'))
  const activity = [
    ...book.bills.map(b => ({ kind: 'bill' as const, date: b.date, id: b.id, b })),
    ...book.settlements.map(s => ({ kind: 'settle' as const, date: s.date, id: s.id, s })),
  ].sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0))

  return (
    <>
      <PageTitle title="Split" sub="Trips, flatmates and dinners: who owes whom, settled over UPI." />

      <div className="grid grid-cols-2 gap-3 md:gap-4">
        <div className="rounded-card bg-pastel-3 p-4 text-on-pastel md:p-5">
          <p className="flex items-center gap-1.5 text-xs font-medium opacity-80">
            <ArrowDownLeft aria-hidden="true" className="size-4" />
            Owed to you
          </p>
          <Amount paise={owedToMe} className="mt-1 block text-2xl font-bold tracking-tight md:text-3xl" />
        </div>
        <div className="rounded-card bg-pastel-1 p-4 text-on-pastel md:p-5">
          <p className="flex items-center gap-1.5 text-xs font-medium opacity-80">
            <ArrowUpRight aria-hidden="true" className="size-4" />
            You owe
          </p>
          <Amount paise={iOwe} className="mt-1 block text-2xl font-bold tracking-tight md:text-3xl" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen({ kind: 'bill' })} className={`${pill} bg-accent text-on-accent`}>
          <Plus aria-hidden="true" className="size-4" />
          Split a cost
        </button>
        <button type="button" onClick={() => setOpen({ kind: 'friend' })} className={`${pill} bg-surface text-text hover:bg-surface-2`}>
          <UserPlus aria-hidden="true" className="size-4" />
          Add friend
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:gap-6 lg:grid-cols-2 lg:items-start">
        <section aria-labelledby="friends-heading" className="min-w-0 rounded-card bg-surface p-5">
          <h2 id="friends-heading" className="text-lg font-semibold text-text">
            Friends
          </h2>
          {book.friends.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-surface-2 text-muted">
                <Users aria-hidden="true" className="size-6" />
              </span>
              <p className="text-sm text-muted">Add the people you split with: flatmates, the trip group, the dinner crew.</p>
            </div>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-border">
              {book.friends.map((f, i) => {
                const v = owed[f.id] ?? 0
                return (
                  <li key={f.id} className="flex min-w-0 items-center gap-3 py-3">
                    <span
                      aria-hidden="true"
                      className={`grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold text-on-pastel ${TONES[i % TONES.length]}`}
                    >
                      {initials(f.name)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpen({ kind: 'friend', friend: f })}
                      className={`group min-w-0 flex-1 rounded-lg text-left ${focusRing}`}
                    >
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-text">
                        {f.name}
                        <Pencil aria-hidden="true" className="size-3 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
                        <span className="sr-only">, edit</span>
                      </span>
                      <span className={`block text-xs ${v > 0 ? 'text-success' : v < 0 ? 'text-danger' : 'text-muted'}`}>
                        {v > 0 ? `owes you ${formatINR(v)}` : v < 0 ? `you owe ${formatINR(-v)}` : 'all settled'}
                      </span>
                    </button>
                    {v !== 0 && (
                      <button
                        type="button"
                        onClick={() => setOpen({ kind: 'settle', friend: f })}
                        className={`h-9 shrink-0 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text hover:bg-bg ${focusRing}`}
                      >
                        Settle<span className="sr-only"> with {f.name}</span>
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          <MyUpi />
        </section>

        <section aria-labelledby="activity-heading" className="min-w-0 rounded-card bg-surface p-5">
          <h2 id="activity-heading" className="text-lg font-semibold text-text">
            Activity
          </h2>
          {activity.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">Split costs and payments back show up here.</p>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-border">
              {activity.map(a => {
                const title =
                  a.kind === 'bill' ? a.b.title : a.s.dir === 'in' ? `${name(a.s.friendId)} paid you` : `You paid ${name(a.s.friendId)}`
                const line =
                  a.kind === 'bill'
                    ? `${name(a.b.paidBy)} paid ${formatINR(a.b.amount)} · ${
                        a.b.shares[ME] !== undefined ? `your share ${formatINR(a.b.shares[ME])}` : 'you’re not in it'
                      }`
                    : 'Settled up'
                return (
                  <li key={a.id} className="flex min-w-0 items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-text">{title}</p>
                      <p className="text-xs text-pretty text-muted">
                        {short(a.date)} · {line}
                      </p>
                    </div>
                    {a.kind === 'settle' && <Amount paise={a.s.amount} className="shrink-0 text-sm font-semibold text-text" />}
                    <button
                      type="button"
                      onClick={() =>
                        window.confirm(`Remove “${title}”? What is owed changes back.`) &&
                        (a.kind === 'bill' ? removeSplit(a.id) : removeSettlement(a.id))
                      }
                      className={`grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger ${focusRing}`}
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                      <span className="sr-only">Remove {title}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <Sheet open={open?.kind === 'bill'} onClose={() => setOpen(null)} label="split-title">
        <BillForm onDone={() => setOpen(null)} onAddFriend={() => setOpen({ kind: 'friend' })} />
      </Sheet>
      <Sheet open={open?.kind === 'friend'} onClose={() => setOpen(null)} label="friend-title">
        <FriendForm friend={open?.kind === 'friend' ? open.friend : undefined} onDone={() => setOpen(null)} />
      </Sheet>
      <Sheet open={open?.kind === 'settle'} onClose={() => setOpen(null)} label="settle-title">
        {open?.kind === 'settle' && (
          <SettleForm friend={open.friend} onDone={() => setOpen(null)} onEdit={() => setOpen({ kind: 'friend', friend: open.friend })} />
        )}
      </Sheet>
    </>
  )
}

// The person's own UPI ID, put in requests so friends can pay with one tap.
function MyUpi() {
  const { state, setMyUpi } = useOrby()
  const saved = state.split?.myUpi ?? ''
  const [text, setText] = useState(saved)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim() && !isUpi(text)) return setError('A UPI ID looks like name@okbank.')
    setError('')
    setMyUpi(text)
    setOk(true)
  }
  return (
    <form onSubmit={save} noValidate className="mt-4 rounded-2xl bg-surface-2 p-4">
      <label htmlFor="my-upi" className="text-sm font-semibold text-text">
        Your UPI ID
      </label>
      <p className="text-xs text-muted">Added to your requests, so friends can pay you back in one tap.</p>
      <div className="mt-2 flex gap-2">
        <input
          id="my-upi"
          value={text}
          onChange={e => {
            setText(e.target.value)
            setOk(false)
          }}
          placeholder="yourname@okbank"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          aria-invalid={Boolean(error)}
          aria-describedby="my-upi-error"
          className={`min-w-0 flex-1 rounded-2xl bg-surface px-4 py-2.5 text-base text-text placeholder:text-muted ${focusRing}`}
        />
        <button
          type="submit"
          disabled={text.trim() === saved}
          className={`inline-flex h-11 shrink-0 items-center gap-1 rounded-pill bg-text px-4 text-sm font-semibold text-bg disabled:opacity-40 ${focusRing}`}
        >
          {ok && text.trim() === saved ? <Check aria-hidden="true" className="size-4" /> : null}
          {ok && text.trim() === saved ? 'Saved' : 'Save'}
        </button>
      </div>
      <p id="my-upi-error" role="alert" className="mt-1 text-sm text-danger empty:hidden">
        {error}
      </p>
    </form>
  )
}

function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: ReactNode }) {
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
      aria-labelledby={label}
      className="sheet m-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-lg md:rounded-card"
    >
      {shown && children}
    </dialog>
  )
}

function Head({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-xl font-semibold">
        {title}
      </h2>
      <button type="button" onClick={onClose} className={`grid size-10 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
        <X aria-hidden="true" className="size-5" />
        <span className="sr-only">Close</span>
      </button>
    </div>
  )
}

const chip = (on: boolean) =>
  `h-10 rounded-pill px-4 text-sm font-medium transition-colors ${focusRing} ${on ? 'bg-text text-bg' : 'bg-surface-2 text-text hover:bg-bg'}`

function BillForm({ onDone, onAddFriend }: { onDone: () => void; onAddFriend: () => void }) {
  const { state, addSplit } = useOrby()
  const book = state.split ?? emptyBook()
  const everyone = [ME, ...book.friends.map(f => f.id)]
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [paidBy, setPaidBy] = useState(ME)
  const [people, setPeople] = useState<string[]>(everyone)
  const [error, setError] = useState('')
  const label = (id: string) => (id === ME ? 'You' : book.friends.find(f => f.id === id)!.name)
  const parsed = parseRupees(amount)
  const each = parsed.ok && people.length ? equalShares(parsed.paise, people) : null

  if (book.friends.length === 0)
    return (
      <div className="flex flex-col gap-5 p-6">
        <Head id="split-title" title="Split a cost" onClose={onDone} />
        <p className="text-sm text-muted">Add someone to split with first.</p>
        <button type="button" onClick={onAddFriend} className={`${pill} bg-accent text-on-accent`}>
          <UserPlus aria-hidden="true" className="size-4" />
          Add friend
        </button>
      </div>
    )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!parsed.ok) return setError(parsed.error)
    // Keep the everyone-order so the odd paise land the same way each time.
    const input = { title, amount: parsed.paise, date, paidBy, people: everyone.filter(p => people.includes(p)) }
    const problem = checkBill(input, book, todayISO())
    if (problem) return setError(problem)
    addSplit(input)
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 p-6">
      <Head id="split-title" title="Split a cost" onClose={onDone} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        What for
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Goa trip stay" maxLength={60} className={fieldClass} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          Total (₹)
          <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="4,500" className={fieldClass} />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          Date
          <input type="date" value={date} max={todayISO()} onChange={e => setDate(e.target.value)} className={fieldClass} />
        </label>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Paid by</legend>
        <div className="flex flex-wrap gap-2">
          {everyone.map(id => (
            <button key={id} type="button" aria-pressed={paidBy === id} onClick={() => setPaidBy(id)} className={chip(paidBy === id)}>
              {label(id)}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Split equally between</legend>
        <div className="flex flex-wrap gap-2">
          {everyone.map(id => {
            const on = people.includes(id)
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => setPeople(p => (on ? p.filter(x => x !== id) : [...p, id]))}
                className={`${chip(on)} inline-flex items-center gap-1.5`}
              >
                {on && <Check aria-hidden="true" className="size-4" />}
                {label(id)}
              </button>
            )
          })}
        </div>
        <p className="text-sm text-muted" aria-live="polite">
          {each && people.length > 0
            ? `${formatINR(Math.max(...Object.values(each)))} each between ${people.length} ${people.length === 1 ? 'person' : 'people'}`
            : 'Pick who shares it.'}
        </p>
      </fieldset>
      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>
      <div className="flex gap-3">
        <button type="button" onClick={onDone} className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold ${focusRing}`}>
          Cancel
        </button>
        <button type="submit" className={`flex-1 rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent ${focusRing}`}>
          Save
        </button>
      </div>
    </form>
  )
}

function FriendForm({ friend, onDone }: { friend?: Friend; onDone: () => void }) {
  const { state, addFriend, updateFriend, removeFriend } = useOrby()
  const book = state.split ?? emptyBook()
  const [name, setName] = useState(friend?.name ?? '')
  const [upi, setUpi] = useState(friend?.upi ?? '')
  const [error, setError] = useState('')
  const owes = friend ? (balances(book)[friend.id] ?? 0) : 0
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const problem = checkFriend(name, upi, book, friend?.id)
    if (problem) return setError(problem)
    if (friend) updateFriend(friend.id, name, upi)
    else addFriend(name, upi)
    onDone()
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 p-6">
      <Head id="friend-title" title={friend ? `Edit ${friend.name}` : 'Add friend'} onClose={onDone} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Name
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Asha"
          maxLength={40}
          autoComplete="off"
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        <span>
          Their UPI ID <span className="font-normal text-muted">(optional)</span>
        </span>
        <input
          value={upi}
          onChange={e => setUpi(e.target.value)}
          placeholder="asha@okicici"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          inputMode="email"
          className={fieldClass}
        />
        <span className="text-xs font-normal text-muted">To pay them back straight from Orby.</span>
      </label>
      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>
      <div className="flex gap-3">
        {friend && (
          <button
            type="button"
            disabled={owes !== 0}
            title={owes !== 0 ? 'Settle up first' : undefined}
            onClick={() => {
              if (window.confirm(`Remove ${friend.name}? Past splits stay in your activity.`)) {
                removeFriend(friend.id)
                onDone()
              }
            }}
            className={`grid size-12 shrink-0 place-items-center rounded-full bg-surface-2 text-danger disabled:opacity-40 ${focusRing}`}
          >
            <Trash2 aria-hidden="true" className="size-5" />
            <span className="sr-only">{owes !== 0 ? `Remove ${friend.name} (settle up first)` : `Remove ${friend.name}`}</span>
          </button>
        )}
        <button type="button" onClick={onDone} className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold ${focusRing}`}>
          Cancel
        </button>
        <button type="submit" className={`flex-1 rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent ${focusRing}`}>
          Save
        </button>
      </div>
    </form>
  )
}

function SettleForm({ friend, onDone, onEdit }: { friend: Friend; onDone: () => void; onEdit: () => void }) {
  const { state, settle } = useOrby()
  const book = state.split ?? emptyBook()
  const owed = balances(book)[friend.id] ?? 0
  const theyOwe = owed > 0
  const [amount, setAmount] = useState((Math.abs(owed) / 100).toFixed(2).replace(/\.00$/, ''))
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const parsed = parseRupees(amount)
  const paise = parsed.ok ? parsed.paise : 0
  const tooMuch = paise > Math.abs(owed)

  const check = () => {
    const problem = !parsed.ok ? parsed.error : tooMuch ? `That is more than the ${formatINR(Math.abs(owed))} owed.` : ''
    setError(problem)
    return !problem
  }
  const record = () => {
    if (!check()) return
    settle(friend.id, paise, theyOwe ? 'in' : 'out')
    onDone()
  }
  // The phone's share sheet (WhatsApp, Messages…), or the clipboard where there is none.
  const ask = async () => {
    if (!check()) return
    const me = state.profile.name.trim() || 'me'
    const link = book.myUpi ? `\nPay with UPI: ${upiLink(book.myUpi, me, paise, 'Orby split')}` : ''
    const text = `Hey ${friend.name}! You owe me ${formatINR(paise)} for our splits.${link}`
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setNote('Request copied. Paste it in a chat.')
      }
    } catch {
      // Closing the share sheet is not an error.
    }
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <Head id="settle-title" title={`Settle with ${friend.name}`} onClose={onDone} />
      <p className={`rounded-2xl p-4 text-sm font-semibold text-on-pastel ${theyOwe ? 'bg-pastel-3' : 'bg-pastel-1'}`}>
        {theyOwe ? `${friend.name} owes you ${formatINR(owed)}` : `You owe ${friend.name} ${formatINR(-owed)}`}
      </p>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Amount (₹)
        <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" className={fieldClass} />
      </label>
      <p role="alert" className="text-sm text-danger empty:hidden">
        {error}
      </p>
      {theyOwe ? (
        <>
          <button type="button" onClick={ask} className={`${pill} bg-surface-2 text-text hover:bg-bg`}>
            <Send aria-hidden="true" className="size-4" />
            Send a request
          </button>
          {!book.myUpi && (
            <p className="-mt-3 text-center text-xs text-muted">Add your UPI ID on the Split page to put a pay link in it.</p>
          )}
          <p role="status" className="-mt-3 text-center text-xs text-muted empty:hidden">
            {note}
          </p>
          <button type="button" onClick={record} className={`${pill} bg-accent text-on-accent`}>
            <Check aria-hidden="true" className="size-4" />
            Mark {parsed.ok ? formatINR(paise) : ''} received
          </button>
        </>
      ) : (
        <>
          {friend.upi ? (
            <a
              href={upiLink(friend.upi, friend.name, parsed.ok && !tooMuch ? paise : Math.abs(owed), 'Orby split')}
              onClick={e => !check() && e.preventDefault()}
              className={`${pill} bg-surface-2 text-text hover:bg-bg`}
            >
              <ArrowUpRight aria-hidden="true" className="size-4" />
              Pay {parsed.ok ? formatINR(paise) : ''} with a UPI app
            </a>
          ) : (
            <button type="button" onClick={onEdit} className={`${pill} bg-surface-2 text-text hover:bg-bg`}>
              Add {friend.name}&rsquo;s UPI ID to pay from here
            </button>
          )}
          <button type="button" onClick={record} className={`${pill} bg-accent text-on-accent`}>
            <Check aria-hidden="true" className="size-4" />
            Mark as paid
          </button>
          <p className="-mt-3 text-center text-xs text-muted">Paid in your UPI app? Come back and mark it here.</p>
        </>
      )}
    </div>
  )
}
