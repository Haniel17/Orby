'use client'

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, Camera, Check, ChevronRight, Plus } from 'lucide-react'
import { AddAccountSheet } from '@/components/add-account-sheet'
import { AppLockRow } from '@/components/app-lock'
import { Avatar } from '@/components/avatar'
import { BankBadge } from '@/components/bank-badge'
import { JoinCard } from '@/components/leaderboard-screen'
import { Mark } from '@/components/mark'
import { EmailRemindersRow, focusRing, LanguageRow, MODULES, ThemePicker, Tile } from '@/components/menu-screen'
import { PhotoCropSheet } from '@/components/photo-crop-sheet'
import { ScheduleEditor } from '@/components/schedule-editor'
import { Select } from '@/components/select'
import { callBoard, useBoard } from '@/lib/board'
import { formatINR, parseRupees } from '@/lib/money'
import { photoProblem } from '@/lib/photo'
import { moduleOn } from '@/lib/sample-data'
import { useOrby, useOrbyOptional } from '@/lib/store'
import { LOOKS } from '@/lib/themes'
import { useLinger } from '@/lib/use-linger'

const LEAVE_MS = 560 // matches .setup[data-setup='leave'] in globals.css
const STEP_KEY = 'orby:setup-step' // this tab's place, so a reload half way carries on from there
const FORM = 'setup-form' // steps with fields to check submit this; Continue is its button

type StepId = 'you' | 'modules' | 'shifts' | 'look' | 'money' | 'lock' | 'alerts' | 'ready'
const HEAD: Record<StepId, { title: string; sub: string }> = {
  you: { title: 'Welcome to Orby', sub: 'Let’s make it yours. It takes about two minutes, and you can change all of it later.' },
  modules: { title: 'What do you want in Orby?', sub: 'Tap to switch things off or on. Your money is always here.' },
  shifts: { title: 'When do you work?', sub: 'Your shifts show in the planner.' },
  look: { title: 'Pick your look', sub: 'Orby changes as you tap.' },
  money: { title: 'Your money', sub: 'So Orby can work out what’s safe to spend until payday.' },
  lock: { title: 'Keep it private', sub: 'Choose a PIN, then add Face ID or your fingerprint to open Orby at a glance.' },
  alerts: { title: 'Stay on track', sub: 'Reminders, and a little competition if you like it.' },
  ready: { title: 'Orby is ready', sub: 'Everything is saved to your account. Change any of it here or later in Settings.' },
}

// Holds the app back until a new account has been set up (state.setup), then opens out of the way as the app rises in.
export function SetupGate({ children }: { children: ReactNode }) {
  const active = Boolean(useOrbyOptional()?.state.setup)
  const shown = useLinger(active, LEAVE_MS)
  return (
    <>
      {shown && <Setup leaving={!active} />}
      <div inert={active} data-locked={active || undefined} className={active ? 'invisible' : undefined}>
        {children}
      </div>
    </>
  )
}

function Setup({ leaving }: { leaving: boolean }) {
  const { state, setSetup } = useOrby()
  const steps = (Object.keys(HEAD) as StepId[]).filter(
    s => s !== 'shifts' || (moduleOn(state.modules, 'work') && moduleOn(state.modules, 'planner')),
  )
  const [step, setStep] = useState<StepId>(() => {
    const saved = sessionStorage.getItem(STEP_KEY) as StepId
    return steps.includes(saved) ? saved : 'you'
  })
  const [back, setBack] = useState(false)
  const at = steps.indexOf(step)
  const heading = useRef<HTMLHeadingElement>(null)
  const go = (to: StepId) => {
    setBack(steps.indexOf(to) < at)
    setStep(to)
    sessionStorage.setItem(STEP_KEY, to)
  }
  const next = () => go(steps[at + 1])
  const finish = () => {
    sessionStorage.removeItem(STEP_KEY)
    setSetup(undefined)
  }
  // Screen readers and the keyboard start each step at its heading.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [step])

  const last = step === 'ready'
  const hasForm = step === 'you' || step === 'shifts' || step === 'money'
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-title"
      data-setup={leaving ? 'leave' : 'show'}
      inert={leaving}
      className="setup fixed inset-0 z-[70] flex flex-col bg-bg text-text"
    >
      <header className="mx-auto flex w-full max-w-2xl shrink-0 items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-2 md:px-6 md:pt-8">
        <button
          type="button"
          disabled={at === 0}
          onClick={() => go(steps[at - 1])}
          className={`grid size-11 shrink-0 place-items-center rounded-full bg-surface transition-opacity duration-300 disabled:opacity-0 ${focusRing}`}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          <span className="sr-only">Back</span>
        </button>
        <div
          role="progressbar"
          aria-label="Setup"
          aria-valuemin={1}
          aria-valuemax={steps.length}
          aria-valuenow={at + 1}
          className="h-1.5 flex-1 overflow-hidden rounded-pill bg-text/10"
        >
          <div
            className="h-full w-full origin-left rounded-pill bg-text transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ transform: `scaleX(${(at + 1) / steps.length})` }}
          />
        </div>
        <button
          type="button"
          disabled={last}
          onClick={() => go('ready')}
          className={`min-h-11 shrink-0 rounded-pill px-3 text-sm font-semibold text-muted transition-opacity duration-300 hover:text-text disabled:opacity-0 ${focusRing}`}
        >
          Skip
        </button>
      </header>

      <div
        key={step}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]"
      >
        <div
          className={`page-in ${back ? 'nav-back' : 'nav-forward'} mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-4 pb-10 md:px-6 md:pt-8`}
        >
          <div>
            {(step === 'you' || last) && <Mark size={56} />}
            <h1
              ref={heading}
              id="setup-title"
              tabIndex={-1}
              className={`text-3xl font-semibold tracking-tight text-balance outline-none md:text-4xl ${step === 'you' || last ? 'mt-5' : ''}`}
            >
              {HEAD[step].title}
            </h1>
            <p className="mt-2 text-pretty text-muted">{HEAD[step].sub}</p>
          </div>
          {step === 'you' && <You onDone={next} />}
          {step === 'modules' && <Modules />}
          {step === 'shifts' && (
            <div className="rounded-card bg-surface p-5">
              <ScheduleEditor formId={FORM} onSaved={next} />
            </div>
          )}
          {step === 'look' && (
            <>
              <div className="rounded-card bg-surface p-2">
                <ThemePicker />
              </div>
              <div className="rounded-card bg-surface p-2">
                <LanguageRow />
              </div>
            </>
          )}
          {step === 'money' && <Money onDone={next} />}
          {step === 'lock' && (
            <div className="rounded-card bg-surface p-2">
              <AppLockRow Tile={Tile} />
              <p className="px-3 pt-1 pb-2 text-sm text-muted">
                Your PIN works on every device you sign in on. Face ID and fingerprints stay on this one.
              </p>
            </div>
          )}
          {step === 'alerts' && <Alerts />}
          {last && <Ready steps={steps} go={go} />}
        </div>
      </div>

      <footer className="mx-auto w-full max-w-2xl shrink-0 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6 md:pb-8">
        <button
          key={hasForm ? 'form' : 'step'}
          type={hasForm ? 'submit' : 'button'}
          form={hasForm ? FORM : undefined}
          onClick={hasForm ? undefined : last ? finish : next}
          className={`min-h-14 w-full rounded-pill bg-text px-6 text-base font-semibold text-bg transition-transform active:scale-[0.98] ${focusRing}`}
        >
          {last ? 'Open Orby' : 'Continue'}
        </button>
      </footer>
    </div>
  )
}

const field = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing}`

function You({ onDone }: { onDone: () => void }) {
  const { state, setName, setPhoto } = useOrby()
  const [name, setNameText] = useState(state.profile.name)
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [cropping, setCropping] = useState<Blob | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Enter your name.')
    setName(name.trim())
    onDone()
  }
  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still fires a change
    if (!f) return
    const problem = photoProblem(f)
    setPhotoError(problem ?? '')
    if (!problem) setCropping(f)
  }
  return (
    <form id={FORM} onSubmit={submit} noValidate className="flex flex-col gap-5 rounded-card bg-surface p-5">
      <div className="flex items-center gap-4">
        <Avatar size={72} />
        <button
          type="button"
          onClick={() => file.current?.click()}
          className={`inline-flex min-h-11 items-center gap-2 rounded-pill bg-surface-2 px-4 text-sm font-semibold ${focusRing}`}
        >
          <Camera aria-hidden="true" className="size-4" />
          {state.profile.photo ? 'Change photo' : 'Add photo'}
        </button>
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={choose}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
        />
      </div>
      {photoError && (
        <p role="alert" className="text-sm text-danger">
          {photoError}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="setup-name" className="text-sm font-medium">
          What should Orby call you?
        </label>
        <input
          id="setup-name"
          value={name}
          maxLength={60}
          autoComplete="name"
          onChange={e => {
            setNameText(e.target.value)
            setError('')
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'setup-name-error' : undefined}
          className={field}
        />
        {error && (
          <p id="setup-name-error" role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
      <PhotoCropSheet
        source={cropping}
        onSave={d => {
          setPhoto(d)
          setCropping(null)
        }}
        onClose={() => setCropping(null)}
      />
    </form>
  )
}

function Modules() {
  const { state, setModule } = useOrby()
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {MODULES.map(({ key, label, hint, Icon, tone }, i) => {
        const on = moduleOn(state.modules, key)
        return (
          <button
            key={key}
            type="button"
            role="switch"
            aria-checked={on}
            onClick={() => setModule(key, !on)}
            style={{ '--i': i } as React.CSSProperties}
            className={`setup-card flex min-w-0 flex-col items-start gap-3 rounded-card p-4 text-left transition-[background-color,scale] duration-300 active:scale-[0.97] ${on ? 'bg-surface' : 'bg-surface/40'} ${focusRing}`}
          >
            <span className="flex w-full items-start justify-between">
              <span className={`transition-opacity duration-300 ${on ? '' : 'opacity-40'}`}>
                <Tile Icon={Icon} tone={tone} />
              </span>
              <span
                aria-hidden="true"
                className={`grid size-6 place-items-center rounded-full border-2 transition-colors duration-300 ${on ? 'border-text bg-text text-bg' : 'border-text/25 text-transparent'}`}
              >
                <Check className={`size-3.5 transition-transform duration-300 ${on ? '' : 'scale-0'}`} strokeWidth={3} />
              </span>
            </span>
            <span className="min-w-0">
              <span className={`block font-semibold ${on ? '' : 'text-muted'}`}>{label}</span>
              <span className="mt-0.5 block text-sm text-pretty text-muted">{hint}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

const ordinal = (n: number) => `${n}${n > 3 && n < 21 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
const DAYS = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `${ordinal(i + 1)} of the month` }))

function Money({ onDone }: { onDone: () => void }) {
  const { state, setPay } = useOrby()
  const [payday, setPayday] = useState(String(state.payday))
  const aside = state.savings.mode === 'amount' ? state.savings.value : Math.round((state.salary * state.savings.value) / 100)
  const [text, setText] = useState(aside ? String(aside / 100) : '')
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = text.trim() ? parseRupees(text, true) : { ok: true as const, paise: 0 }
    if (!p.ok) return setError(p.error)
    setPay(Number(payday), p.paise)
    onDone()
  }
  return (
    <>
      <form id={FORM} onSubmit={submit} noValidate className="grid gap-5 rounded-card bg-surface p-5 md:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="setup-payday" className="text-sm font-medium">
            Payday
          </label>
          <Select id="setup-payday" value={payday} options={DAYS} onChange={setPayday} className={field} />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor="setup-aside" className="text-sm font-medium">
            Save each month <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="setup-aside"
            value={text}
            inputMode="decimal"
            autoComplete="off"
            placeholder="₹0"
            onChange={e => {
              setText(e.target.value)
              setError('')
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'setup-aside-error' : 'setup-aside-hint'}
            className={field}
          />
          {error ? (
            <p id="setup-aside-error" role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : (
            <p id="setup-aside-hint" className="text-sm text-muted">
              Kept out of what’s safe to spend.
            </p>
          )}
        </div>
      </form>
      <section aria-labelledby="setup-cards" className="rounded-card bg-surface p-5">
        <h2 id="setup-cards" className="font-semibold">
          Your cards
        </h2>
        <p className="mt-0.5 text-sm text-muted">Bank accounts and cash. Orby only ever keeps a name and the last 4 digits.</p>
        {state.accounts.length > 0 && (
          <ul className="mt-4 flex flex-col gap-3">
            {state.accounts.map(a => (
              <li key={a.id} className="flex min-w-0 items-center gap-3">
                <BankBadge bank={a.bank} kind={a.kind} className="size-10" />
                <span className="min-w-0 flex-1 truncate font-medium" translate="no">
                  {a.nickname}
                </span>
                <span className="shrink-0 text-sm text-muted tabular-nums">{formatINR(a.openingBalance)}</span>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={`mt-4 inline-flex min-h-11 items-center gap-2 rounded-pill bg-surface-2 px-5 text-sm font-semibold ${focusRing}`}
        >
          <Plus aria-hidden="true" className="size-4" />
          {state.accounts.length ? 'Add another' : 'Add a card'}
        </button>
      </section>
      <AddAccountSheet open={adding} onClose={() => setAdding(false)} />
    </>
  )
}

function Alerts() {
  const board = useBoard()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    callBoard().catch(() => setFailed(true))
  }, [])
  return (
    <>
      <div className="rounded-card bg-surface p-2">
        <EmailRemindersRow />
      </div>
      {board?.me ? (
        <p className="flex items-center gap-3 rounded-card bg-surface p-5">
          <Check aria-hidden="true" className="size-5 shrink-0 text-success" />
          <span>
            You’re on the leaderboard as{' '}
            <strong translate="no" className="font-semibold">
              {board.me.name}
            </strong>
            .
          </span>
        </p>
      ) : board ? (
        <JoinCard data={board} onDone={() => {}} />
      ) : (
        failed && <p className="rounded-card bg-surface p-5 text-sm text-muted">You can join the leaderboard later from the menu.</p>
      )}
    </>
  )
}

// What was chosen, each line a way back to its step.
function Ready({ steps, go }: { steps: StepId[]; go: (s: StepId) => void }) {
  const { state } = useOrby()
  const on = MODULES.filter(m => moduleOn(state.modules, m.key)).length
  const cards = state.accounts.length
  const theme = state.theme ?? 'light'
  const rows: { step: StepId; label: string; value: string }[] = [
    { step: 'modules', label: 'Features', value: `${on} of ${MODULES.length} on` },
    { step: 'shifts', label: 'Work', value: `${state.schedule.start} to ${state.schedule.end}` },
    { step: 'look', label: 'Look', value: theme === 'system' ? 'System' : LOOKS[theme].label },
    { step: 'money', label: 'Money', value: `Payday ${ordinal(state.payday)} · ${cards || 'no'} ${cards === 1 ? 'card' : 'cards'}` },
    { step: 'lock', label: 'App lock', value: state.lock ? 'On' : 'Off' },
    { step: 'alerts', label: 'Reminders', value: state.emailReminders === false ? 'Off' : 'On' },
  ]
  return (
    <ul className="rounded-card bg-surface p-2">
      {rows
        .filter(r => steps.includes(r.step))
        .map((r, i) => (
          <li key={r.step} className="setup-card" style={{ '--i': i } as React.CSSProperties}>
            <button
              type="button"
              onClick={() => go(r.step)}
              className={`flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-surface-2 ${focusRing}`}
            >
              <span className="min-w-0 flex-1 font-semibold">{r.label}</span>
              <span className="text-right text-sm text-muted">{r.value}</span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
            </button>
          </li>
        ))}
    </ul>
  )
}
