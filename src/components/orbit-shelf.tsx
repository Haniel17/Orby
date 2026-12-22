'use client'

import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { AddBox, Field, RemoveButton, Tile, type Notify } from '@/components/orbit-parts'
import { focusRing } from '@/components/plans-screens'
import { Roll } from '@/components/roll'
import {
  BOOKS_MAX,
  changeShelf,
  daysSince,
  daysToFinish,
  EMPTY_ORBIT,
  HABITS_MAX,
  PAGES_GOAL,
  PAGES_MAX,
  PIC_CHARS,
  PICS_MAX,
  readTo,
  shelfOf,
  TEXT_MAX,
  type Book,
} from '@/lib/orbit'
import { PHOTO_TYPES, smallPicture } from '@/lib/photo'
import { addDays, isoOf } from '@/lib/planner'
import { newId, useOrby } from '@/lib/store'
import { useLinger } from '@/lib/use-linger'

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const COVERS = ['bg-pastel-1', 'bg-pastel-2', 'bg-pastel-3', 'bg-pastel-4']
const look = (id: string) => [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
const board = 'h-2.5 rounded-full bg-text/15'

export function Library({ today, notify }: { today: Date; notify: Notify }) {
  const { state, changeOrbit } = useOrby()
  const [openId, setOpenId] = useState<string | null>(null)
  const o = state.orbit ?? EMPTY_ORBIT
  const books = shelfOf(o)
  const reading = books.filter(b => !b.done)
  const finished = books.filter(b => b.done).sort((a, b) => b.done!.localeCompare(a.done!))
  const year = today.getUTCFullYear()
  const thisYear = finished.filter(b => b.done!.startsWith(String(year))).length
  const pages = o.days[isoOf(today)]?.pages ?? 0
  const open = books.find(b => b.id === openId)

  return (
    <Tile id="read" title="Library" sub={thisYear ? `${thisYear} finished in ${year}` : `${pages} of ${PAGES_GOAL} pages today`}>
      {reading.length > 0 && (
        <>
          <ul className="flex gap-5 overflow-x-auto px-1 pt-2">
            {reading.map(b => (
              <li key={b.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setOpenId(b.id)}
                  aria-label={`Open ${b.title}`}
                  className={`group flex items-end gap-3 rounded-lg text-left ${focusRing}`}
                >
                  <span
                    translate="no"
                    className={`book-cover flex h-38 w-26 shrink-0 flex-col justify-between rounded-r-lg rounded-l-xs p-3 text-on-pastel ${COVERS[look(b.id) % 4]}`}
                  >
                    <span className="line-clamp-4 text-sm leading-tight font-bold wrap-break-word">{b.title}</span>
                    <span className="truncate text-xs">{b.by}</span>
                  </span>
                  <span className="w-24 pb-3 text-sm">
                    <span className="block font-semibold">{b.at ? `Page ${b.at}` : 'Not started'}</span>
                    {b.pages && <span className="block text-muted">of {b.pages}</span>}
                    {b.pages && (
                      <span className="mt-2 block h-1.5 overflow-hidden rounded-pill bg-surface-2">
                        <span
                          className="grow-bar block h-full rounded-pill bg-text"
                          style={{ width: `${Math.min(1, b.at / b.pages) * 100}%` }}
                        />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div aria-hidden="true" className={board} />
        </>
      )}
      {finished.length > 0 && (
        <>
          <ul className="mt-4 flex items-end gap-1 overflow-x-auto px-1 pt-2" aria-label="Finished">
            {finished.map(b => {
              const n = look(b.id)
              return (
                <li key={b.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setOpenId(b.id)}
                    aria-label={`Open ${b.title}`}
                    title={b.title}
                    style={{ height: 112 + (n % 5) * 8 }}
                    className={`book-spine grid w-11 place-items-center rounded-t-sm text-on-pastel ${COVERS[n % 4]} ${focusRing}`}
                  >
                    <span translate="no" className="max-h-28 truncate text-xs font-bold [writing-mode:vertical-rl]">
                      {b.title}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <div aria-hidden="true" className={board} />
        </>
      )}
      {books.length === 0 && <p className="mb-1 text-sm text-muted">What are you reading? Add it, then open it to move your page.</p>}
      {books.length < BOOKS_MAX && (
        <div className="mt-4 flex sm:max-w-md">
          <AddBox
            label="Add a book"
            placeholder="Add a book"
            onAdd={title => {
              const id = newId()
              changeOrbit(x => changeShelf(x, bs => [...bs, { id, title, at: 0 }]))
              setOpenId(id)
            }}
          />
        </div>
      )}
      <BookSheet
        book={open ?? null}
        today={today}
        onClose={() => setOpenId(null)}
        onRemove={b => {
          setOpenId(null)
          changeOrbit(x => changeShelf(x, bs => bs.filter(i => i.id !== b.id)))
          notify(`Removed ${b.title}`, () => changeOrbit(x => changeShelf(x, bs => [...bs, b])))
        }}
      />
    </Tile>
  )
}

// The book opened flat: the note on the left page, how far you are on the right.
function BookSheet({ book, today, onClose, onRemove }: { book: Book | null; today: Date; onClose(): void; onRemove(b: Book): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const shown = useLinger(book)
  const isOpen = book !== null
  useEffect(() => {
    const d = ref.current
    if (isOpen && !d?.open) d?.showModal()
    if (!isOpen && d?.open) d.close()
  }, [isOpen])
  return (
    <dialog
      ref={ref}
      aria-labelledby="book-title"
      onClose={onClose}
      className="sheet m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-3xl md:rounded-card"
    >
      {shown && <Pages key={shown.id} book={shown} today={today} onClose={onClose} onRemove={onRemove} />}
    </dialog>
  )
}

function Pages({ book, today, onClose, onRemove }: { book: Book; today: Date; onClose(): void; onRemove(b: Book): void }) {
  const { state, changeOrbit } = useOrby()
  const [drag, setDrag] = useState<number | null>(null)
  const iso = isoOf(today)
  const at = drag ?? book.at
  const left = daysToFinish(state.orbit ?? EMPTY_ORBIT, { ...book, at }, today)
  const set = (patch: Partial<Book>) => changeOrbit(x => changeShelf(x, bs => bs.map(b => (b.id === book.id ? { ...b, ...patch } : b))))
  const go = (page: number) => changeOrbit(x => readTo(x, book.id, page, iso))
  const settle = () => {
    if (drag !== null) go(drag)
    setDrag(null)
  }
  const line = 'h-11 w-full border-b border-border focus:border-text'
  return (
    <div className="grid md:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:order-2">
        <div className="flex items-start justify-between gap-3">
          <h2 id="book-title" translate="no" className="min-w-0 text-2xl leading-tight font-bold wrap-break-word">
            {book.title}
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className={`-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-2 ${focusRing}`}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <Field
          label="Author"
          value={book.by ?? ''}
          placeholder="Who wrote it?"
          onSave={by => set({ by: by || undefined })}
          className={line}
        />
        <label className="flex items-center justify-between gap-3 text-sm font-medium">
          Pages in the book
          <input
            key={book.pages ?? 0}
            type="number"
            inputMode="numeric"
            min={1}
            max={PAGES_MAX}
            defaultValue={book.pages}
            onBlur={e => {
              const n = Math.round(Number(e.target.value))
              if (!e.target.value) set({ pages: undefined })
              else if (n >= 1 && n <= PAGES_MAX) set({ pages: n, at: Math.min(book.at, n) })
              else e.target.value = String(book.pages ?? '')
            }}
            onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
            className={`h-11 w-24 rounded-2xl bg-surface-2 px-3 text-right text-base ${focusRing}`}
          />
        </label>
        <p className="flex items-baseline gap-2" aria-live="polite">
          <span className="text-6xl font-extrabold tracking-tighter">
            <Roll value={at} />
          </span>
          <span className="text-muted">{book.pages ? `of ${book.pages} pages` : 'pages in'}</span>
        </p>
        {book.pages && (
          <input
            type="range"
            aria-label="Page you are on"
            min={0}
            max={book.pages}
            value={at}
            onChange={e => setDrag(Number(e.target.value))}
            onPointerUp={settle}
            onKeyUp={settle}
            onBlur={settle}
            className="h-11 w-full accent-text"
          />
        )}
        <div className="grid grid-cols-4 gap-2">
          {[-5, 5, 10, 25].map(n => (
            <button
              key={n}
              type="button"
              aria-label={`${n > 0 ? 'On' : 'Back'} ${Math.abs(n)} pages`}
              onClick={() => go(book.at + n)}
              className={`h-11 rounded-pill bg-surface-2 font-semibold tabular-nums transition-transform active:scale-90 ${focusRing}`}
            >
              {n > 0 ? '+' : '−'}
              {Math.abs(n)}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">
          {book.done
            ? `Finished on ${dateFmt.format(new Date(`${book.done}T00:00:00Z`))}`
            : left !== null
              ? `${book.pages! - at} pages to go. At your pace, done by ${dateFmt.format(addDays(today, left))}.`
              : book.pages
                ? 'That was the last page.'
                : 'Add how long it is to see when you’ll finish.'}
        </p>
        <div className="mt-auto flex gap-3">
          <button
            type="button"
            onClick={() => {
              if (book.done) return set({ done: undefined })
              set({ done: iso })
              onClose()
            }}
            className={`min-h-12 flex-1 rounded-pill bg-text px-5 font-semibold text-bg ${focusRing}`}
          >
            {book.done ? 'Back to reading' : 'Mark as finished'}
          </button>
          <button
            type="button"
            onClick={() => onRemove(book)}
            className={`min-h-12 rounded-pill bg-surface-2 px-5 font-semibold text-danger ${focusRing}`}
          >
            Remove
          </button>
        </div>
      </div>
      <div className="book-page flex flex-col gap-4 p-6 md:order-1 md:border-r md:border-border">
        <span
          aria-hidden="true"
          translate="no"
          className={`book-cover hidden h-38 w-26 rounded-r-lg rounded-l-xs p-3 text-sm leading-tight font-bold text-on-pastel md:block ${COVERS[look(book.id) % 4]}`}
        >
          <span className="line-clamp-5 wrap-break-word">{book.title}</span>
        </span>
        <label htmlFor="book-note" className="text-sm font-semibold">
          What stayed with you?
        </label>
        <textarea
          id="book-note"
          defaultValue={book.note}
          rows={6}
          maxLength={2000}
          placeholder="A line, a thought, who to lend it to"
          onBlur={e => e.target.value.trim() !== (book.note ?? '') && set({ note: e.target.value.trim() || undefined })}
          className={`w-full flex-1 resize-none rounded-2xl bg-surface-2 p-4 text-base placeholder:text-muted ${focusRing}`}
        />
      </div>
    </div>
  )
}

const TILT = ['-2deg', '1.5deg', '-1deg', '2deg', '-1.5deg', '1deg']
export function VisionBoard({ notify }: { notify: Notify }) {
  const { state, changeOrbit } = useOrby()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pics = state.orbit?.pics ?? []
  const change = (f: (p: typeof pics) => typeof pics) => changeOrbit(x => ({ ...x, pics: f(x.pics ?? []) }))
  async function add(file: File | undefined) {
    if (!file) return
    setError('')
    if (!PHOTO_TYPES.includes(file.type)) return setError('Choose a JPEG, PNG or WebP picture.')
    setBusy(true)
    try {
      const src = await smallPicture(file, 560, PIC_CHARS)
      change(p => [...p, { id: newId(), src, text: '' }])
    } catch {
      setError('That picture could not be opened. Try another one.')
    }
    setBusy(false)
  }
  return (
    <Tile id="vision" title="Vision board" sub={`${pics.length} of ${PICS_MAX}`}>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {pics.map((p, i) => (
          <li
            key={p.id}
            style={{ rotate: TILT[i % 6] }}
            className="pic relative min-w-0 rounded-lg bg-white p-2 pb-1 text-[#141414] shadow-md transition-[rotate,scale] duration-300 hover:scale-[1.03]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL; next/image adds nothing here */}
            <img src={p.src} alt={p.text || 'Picture on your vision board'} className="aspect-square w-full rounded-sm object-cover" />
            <Field
              label="Caption"
              value={p.text}
              placeholder="Say what it is"
              onSave={text => change(x => x.map(k => (k.id === p.id ? { ...k, text } : k)))}
              className="h-10 w-full text-center text-sm font-medium"
            />
            <button
              type="button"
              aria-label={`Remove ${p.text || 'this picture'}`}
              onClick={() => {
                change(x => x.filter(k => k.id !== p.id))
                notify('Took a picture down', () => change(x => [...x.slice(0, i), p, ...x.slice(i)]))
              }}
              className={`absolute top-0 right-0 grid size-11 place-items-center ${focusRing}`}
            >
              <span className="grid size-7 place-items-center rounded-full bg-black/60 text-white">
                <X aria-hidden="true" className="size-3.5" />
              </span>
            </button>
          </li>
        ))}
        {pics.length < PICS_MAX && (
          <li>
            <label className="grid h-full min-h-36 cursor-pointer place-content-center justify-items-center gap-2 rounded-lg border-2 border-dashed border-border p-3 text-center text-sm font-medium text-muted transition-colors hover:text-text has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-accent">
              <ImagePlus aria-hidden="true" className="size-6" />
              {busy ? 'Adding…' : pics.length ? 'Add a picture' : 'Add a picture of what you’re working towards'}
              <input
                type="file"
                accept={PHOTO_TYPES.join(',')}
                disabled={busy}
                onChange={e => {
                  void add(e.target.files?.[0])
                  e.target.value = ''
                }}
                className="sr-only"
              />
            </label>
          </li>
        )}
      </ul>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </Tile>
  )
}

export function Countdowns({ today, notify }: { today: Date; notify: Notify }) {
  const { state, changeOrbit } = useOrby()
  const all = state.orbit?.ahead ?? []
  const change = (f: (a: typeof all) => typeof all) => changeOrbit(x => ({ ...x, ahead: f(x.ahead ?? []) }))
  const iso = isoOf(today)
  const box = `h-11 min-w-0 rounded-2xl bg-surface-2 px-4 text-base text-text ${focusRing}`
  return (
    <Tile id="ahead" title="Counting down">
      <ul className="flex flex-col gap-3">
        {[...all]
          .sort((a, b) => a.date.localeCompare(b.date))
          .map(a => {
            const left = -Math.round((today.getTime() - Date.parse(`${a.date}T00:00:00Z`)) / 86_400_000)
            const past = daysSince(a.date, today)
            return (
              <li key={a.id} className="flex min-w-0 items-center gap-3">
                <p className="min-w-14 shrink-0 text-4xl font-extrabold tracking-tighter">
                  <Roll value={Math.abs(left)} />
                </p>
                <div className="min-w-0 flex-1">
                  <p translate="no" className="truncate font-medium">
                    {a.name}
                  </p>
                  <p className="text-xs text-muted">
                    {left === 0 ? 'It’s today' : left > 0 ? (left === 1 ? 'day to go' : 'days to go') : past === 1 ? 'day ago' : 'days ago'}{' '}
                    · {dateFmt.format(new Date(`${a.date}T00:00:00Z`))}
                  </p>
                </div>
                <RemoveButton
                  label={`Remove ${a.name}`}
                  onClick={() => {
                    change(x => x.filter(k => k.id !== a.id))
                    notify(`Removed ${a.name}`, () => change(x => [...x, a]))
                  }}
                />
              </li>
            )
          })}
      </ul>
      {all.length < HABITS_MAX && (
        <form
          onSubmit={e => {
            e.preventDefault()
            const form = e.currentTarget
            const data = new FormData(form)
            const name = String(data.get('name')).trim()
            const date = String(data.get('date'))
            if (!name || !date) return
            change(x => [...x, { id: newId(), name, date }])
            form.reset()
          }}
          className={`flex flex-col gap-2 ${all.length ? 'mt-5' : ''}`}
        >
          <input
            name="name"
            required
            maxLength={TEXT_MAX}
            aria-label="What are you looking forward to?"
            placeholder="Goa with friends"
            autoComplete="off"
            className={`${box} placeholder:text-muted`}
          />
          <div className="flex gap-2">
            <input name="date" type="date" required min={iso} aria-label="On which day?" className={`${box} flex-1`} />
            <button type="submit" className={`h-11 shrink-0 rounded-pill bg-text px-5 text-sm font-semibold text-bg ${focusRing}`}>
              Add
            </button>
          </div>
        </form>
      )}
    </Tile>
  )
}
