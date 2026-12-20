'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import {
  Activity,
  Bell,
  Briefcase,
  CalendarDays,
  ListChecks,
  Camera,
  ChevronRight,
  CreditCard,
  Download,
  Gauge,
  Gift,
  HandCoins,
  LineChart,
  LogOut,
  Monitor,
  Moon,
  RotateCcw,
  Sun,
  Pencil,
  Puzzle,
  ShieldCheck,
  Sparkle,
  Target,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Avatar, flyIn } from '@/components/avatar'
import { ExportCsvButton } from '@/components/export-csv-button'
import { ScheduleEditor } from '@/components/schedule-editor'
import { photoProblem } from '@/lib/photo'
import { PhotoCropSheet } from '@/components/photo-crop-sheet'
import { authClient } from '@/lib/auth-client'
import { KEY, UNSENT_KEY } from '@/lib/saved-state'
import { moduleOn, type ModuleKey, type Theme } from '@/lib/sample-data'
import { useOrby } from '@/lib/store'

const NAME_MAX = 60
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

// A titled group of rows or controls, as in a phone's own settings.
function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="min-w-0 scroll-mt-6">
      <h2 id={`${id}-heading`} className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted uppercase">
        {title}
      </h2>
      <div className="rounded-card bg-surface p-2">{children}</div>
    </section>
  )
}

// A coloured icon tile, so each row can be found at a glance.
function Tile({ Icon, tone }: { Icon: LucideIcon; tone: string }) {
  return (
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-xl text-on-pastel ${tone}`}>
      <Icon className="size-[1.125rem]" />
    </span>
  )
}

function LinkRow({ href, Icon, tone, label, detail }: { href: string; Icon: LucideIcon; tone: string; label: string; detail: string }) {
  return (
    <Link
      href={href}
      className={`flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-surface-2 active:bg-surface-2 ${focusRing}`}
    >
      <Tile Icon={Icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">{label}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
    </Link>
  )
}

export function MenuScreen() {
  const { state } = useOrby()
  const limits = Object.keys(state.budgets).length
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">Settings</h1>
      <ProfileHero />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <Group id="money" title="Money">
            <LinkRow
              href="/finance/accounts"
              Icon={CreditCard}
              tone="bg-pastel-2"
              label="Cards and accounts"
              detail={`${state.accounts.length} ${state.accounts.length === 1 ? 'account' : 'accounts'}`}
            />
            <LinkRow
              href="/finance/budgets"
              Icon={Gauge}
              tone="bg-pastel-3"
              label="Budgets"
              detail={limits ? `${limits} monthly ${limits === 1 ? 'limit' : 'limits'}` : 'No limits yet'}
            />
            <LinkRow
              href="/finance/goals"
              Icon={Target}
              tone="bg-pastel-1"
              label="Savings goals"
              detail={state.goals.length ? `${state.goals.length} on the go` : 'None yet'}
            />
          </Group>
          <Group id="play" title="Play">
            <LinkRow href="/play" Icon={Puzzle} tone="bg-pastel-2" label="Trail" detail="Today’s puzzle and leaderboard" />
          </Group>
          <Group id="modules" title="Modules">
            <ModuleSwitches />
          </Group>
          <Group id="data" title="Your data">
            <div className="flex flex-col gap-4 p-3">
              <div className="flex items-start gap-3">
                <Tile Icon={ShieldCheck} tone="bg-pastel-4" />
                <p className="min-w-0 text-sm text-muted">
                  Everything is saved to your account and kept in step across your devices. Card numbers are never stored, only the last 4
                  digits.
                </p>
              </div>
              <div className="flex items-start gap-3">
                <Tile Icon={Download} tone="bg-pastel-2" />
                <div className="min-w-0">
                  <p className="text-sm text-muted">Every transaction as a spreadsheet file, for Excel, Numbers or Google Sheets.</p>
                  <ExportCsvButton className="mt-3" />
                </div>
              </div>
            </div>
          </Group>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Group id="appearance" title="Appearance">
            <AppearanceRow />
          </Group>
          {moduleOn(state.modules, 'work') && (
            <Group id="work-schedule" title="Work schedule">
              <div className="flex flex-col gap-4 p-3">
                <div className="flex items-center gap-3">
                  <Tile Icon={Briefcase} tone="bg-pastel-3" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-text">Your shifts</span>
                    <span className="block text-sm text-muted">Shown on Home and in the planner</span>
                  </span>
                </div>
                <ScheduleEditor />
              </div>
            </Group>
          )}
          <Group id="notifications" title="Notifications">
            <EmailRemindersRow />
          </Group>
          <Group id="account" title="Account">
            <AdminRow />
            <AccountRow />
            <StartFreshRow />
          </Group>
        </div>
      </div>
    </div>
  )
}

// Only the app's owner gets this row (api/admin answers 404 to everyone else); the page itself asks for Face ID.
function AdminRow() {
  const [owner, setOwner] = useState(false)
  useEffect(() => {
    let live = true
    fetch('/api/admin', { cache: 'no-store' })
      .then(r => live && setOwner(r.ok))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  if (!owner) return null
  return <LinkRow href="/menu/admin" Icon={Sparkle} tone="bg-pastel-1" label="Admin" detail="Everyone using Orby · Face ID or Touch ID" />
}

// Reminder emails (api/reminders) go only to a confirmed address; until then this row offers the confirmation link.
function EmailRemindersRow() {
  const { state, setEmailReminders } = useOrby()
  const { data } = authClient.useSession()
  const [link, setLink] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const on = state.emailReminders !== false
  const unconfirmed = data !== null && data !== undefined && !data.user.emailVerified
  async function sendLink() {
    if (!data) return
    setLink('sending')
    const r = await authClient.sendVerificationEmail({ email: data.user.email, callbackURL: '/menu' })
    setLink(r.error ? 'error' : 'sent')
  }
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={Bell} tone="bg-pastel-1" />
      <div className="min-w-0 flex-1">
        <p id="email-reminders" className="font-semibold text-text">
          Email reminders
        </p>
        <p className="text-sm text-muted">
          {unconfirmed
            ? `Confirm ${data.user.email} to get them.`
            : 'Task reminders, bills before they’re due, and a 7 am plan for your day.'}
        </p>
        {unconfirmed && on && (
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" aria-live="polite">
            <button
              type="button"
              disabled={link === 'sending' || link === 'sent'}
              onClick={sendLink}
              className={`min-h-9 rounded-pill bg-surface-2 px-3.5 font-semibold text-text disabled:opacity-60 ${focusRing}`}
            >
              {link === 'sending' ? 'Sending…' : link === 'sent' ? 'Link sent' : 'Send confirmation link'}
            </button>
            {link === 'sent' && <span className="text-muted">Check your inbox, and spam too.</span>}
            {link === 'error' && <span className="text-danger">Couldn’t send it. Try again in a minute.</span>}
          </p>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="email-reminders"
        onClick={() => setEmailReminders(!on)}
        className={`relative h-7 w-12 shrink-0 self-start rounded-pill transition-colors duration-300 ${on ? 'bg-accent' : 'bg-surface-2'} ${focusRing}`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-0.5 left-0.5 size-6 rounded-full shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            on ? 'translate-x-5 bg-on-accent' : 'translate-x-0 bg-muted'
          }`}
        />
      </button>
    </div>
  )
}

function AccountRow() {
  const { data } = authClient.useSession()
  const { saveNow } = useOrby()
  const [busy, setBusy] = useState(false)
  async function signOut() {
    setBusy(true)
    // The last change goes to the account before this device's copy is cleared.
    await saveNow()
    await authClient.signOut()
    // This device's copy belongs to the account; the next person to sign in here starts from their own.
    try {
      localStorage.removeItem(KEY)
      localStorage.removeItem(UNSENT_KEY)
      for (const k of Object.keys(localStorage)) if (k.startsWith('orby:trail:')) localStorage.removeItem(k) // Trail lines (trail-screen.tsx)
    } catch {
      // Storage refused: the account still signs out, and the copy is replaced by the next account's data.
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops the signed-out account's data from memory
    window.location.assign('/sign-in')
  }
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={UserRound} tone="bg-pastel-4" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">Signed in</span>
        <span className="block truncate text-sm text-muted">{data?.user.email ?? '…'}</span>
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={signOut}
        className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text disabled:opacity-60 ${focusRing}`}
      >
        <LogOut aria-hidden="true" className="size-4" />
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  )
}

const LOOKS: { value: Theme; label: string; Icon: LucideIcon }[] = [
  { value: 'system', label: 'System', Icon: Monitor },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
]

// Light, dark, or the phone's own setting; saved with the account (ThemeSync applies it).
function AppearanceRow() {
  const { state, setTheme } = useOrby()
  const current = state.theme ?? 'light'
  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex items-center gap-3">
        <Tile Icon={current === 'dark' ? Moon : Sun} tone="bg-pastel-3" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-text">Theme</span>
          <span className="block text-sm text-muted">{current === 'system' ? 'Follows your device' : `Always ${current}`}</span>
        </span>
      </div>
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1 rounded-pill bg-surface-2 p-1">
        {LOOKS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={current === value}
            onClick={() => setTheme(value)}
            className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-pill px-3 text-sm font-semibold transition-colors ${focusRing} ${
              current === value ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text'
            }`}
          >
            <Icon aria-hidden="true" className="size-4" />
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

// Clears every entry on this account, on all devices; Groww holdings come back from Groww on their own.
function StartFreshRow() {
  const { startFresh } = useOrby()
  function confirmAndReset() {
    if (
      window.confirm(
        'Start fresh? This deletes all your accounts, transactions, bills, debts, goals, deposits, tasks and planner entries on every device. It can’t be undone. Groww holdings stay.',
      )
    )
      startFresh()
  }
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={RotateCcw} tone="bg-pastel-1" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">Start fresh</span>
        <span className="block text-sm text-muted">Set everything to zero</span>
      </span>
      <button
        type="button"
        onClick={confirmAndReset}
        className={`inline-flex min-h-10 shrink-0 items-center rounded-pill bg-surface-2 px-4 text-sm font-semibold text-danger ${focusRing}`}
      >
        Reset
      </button>
    </div>
  )
}

function ProfileHero() {
  const { state, setName, setPhoto } = useOrby()
  const [editing, setEditing] = useState(false)
  const [name, setNameText] = useState(state.profile.name)
  const [nameError, setNameError] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [cropping, setCropping] = useState<Blob | string | null>(null) // a new file, or the current photo to re-adjust
  const openTasks = state.tasks.filter(t => !t.done).length

  function saveName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed === '' || trimmed.length > NAME_MAX) return setNameError(`Enter a name between 1 and ${NAME_MAX} characters.`)
    setName(trimmed)
    setNameText(trimmed)
    setNameError(null)
    setEditing(false)
    setMsg({ tone: 'ok', text: 'Name saved.' })
  }

  function chooseFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = '' // so choosing the same file again still fires a change
    if (!file) return
    const problem = photoProblem(file)
    if (problem) return setMsg({ tone: 'error', text: problem })
    setMsg(null)
    setCropping(file)
  }

  function saveCrop(dataUrl: string) {
    setPhoto(dataUrl)
    setCropping(null)
    setMsg({ tone: 'ok', text: 'Picture updated.' })
  }

  // Grows out of the small picture that was tapped on Home, instead of the page just swapping.
  const heroRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (heroRef.current) flyIn(heroRef.current)
  }, [])

  const stats = [
    { label: 'Accounts', value: state.accounts.length },
    { label: 'Goals', value: state.goals.length },
    { label: 'Open tasks', value: openTasks },
  ]

  return (
    <section aria-labelledby="profile-heading" className="relative overflow-hidden rounded-card bg-surface">
      {/* The banner: two soft pastel blobs on the main pastel, behind the picture. */}
      <div aria-hidden="true" className="relative h-28 overflow-hidden bg-pastel-2 md:h-36">
        <div className="absolute -top-10 -right-8 size-44 rounded-full bg-pastel-1 opacity-80 blur-2xl" />
        <div className="absolute -bottom-16 left-1/4 size-48 rounded-full bg-pastel-3 opacity-70 blur-2xl" />
      </div>
      <div className="px-5 pb-5 md:px-6">
        <div className="-mt-16 flex items-end justify-between gap-3">
          <div className="relative">
            <div ref={heroRef} className="origin-top-left rounded-full p-1 ring-4 ring-surface">
              <Avatar size={128} />
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={`absolute right-0 bottom-0 grid size-9 place-items-center rounded-full bg-text text-bg shadow-md ring-4 ring-surface transition-transform active:scale-90 disabled:opacity-60 ${focusRing}`}
            >
              <Camera aria-hidden="true" className="size-4" />
              <span className="sr-only">{state.profile.photo ? 'Change photo' : 'Add photo'}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={chooseFile}
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
            />
          </div>
          {state.profile.photo && (
            <span className="mb-1 flex gap-2">
              <button
                type="button"
                onClick={() => setCropping(state.profile.photo ?? null)}
                className={`min-h-9 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
              >
                Adjust
              </button>
              <button
                type="button"
                onClick={() => {
                  setPhoto(undefined)
                  setMsg({ tone: 'ok', text: 'Picture removed. Your initials show instead.' })
                }}
                className={`min-h-9 rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
              >
                Remove
              </button>
            </span>
          )}
          <PhotoCropSheet source={cropping} onSave={saveCrop} onClose={() => setCropping(null)} />
        </div>

        {editing ? (
          <form noValidate onSubmit={saveName} className="mt-4 flex flex-col gap-2">
            <label htmlFor="profile-name" className="text-sm font-medium text-text">
              Your name
            </label>
            <div className="flex gap-2">
              <input
                id="profile-name"
                name="name"
                autoComplete="name"
                autoFocus
                value={name}
                maxLength={NAME_MAX}
                onChange={e => setNameText(e.target.value)}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? 'profile-name-error' : undefined}
                className={`min-w-0 flex-1 rounded-2xl bg-surface-2 px-4 py-3 text-base text-text ${focusRing}`}
              />
              <button type="submit" className={`min-h-11 rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent ${focusRing}`}>
                Save
              </button>
            </div>
            {nameError && (
              <p id="profile-name-error" role="alert" className="text-sm text-danger">
                {nameError}
              </p>
            )}
          </form>
        ) : (
          <div className="mt-3 flex items-center gap-2">
            <h2 id="profile-heading" className="min-w-0 truncate text-2xl font-bold tracking-tight text-text">
              {state.profile.name}
            </h2>
            <button
              type="button"
              onClick={() => {
                setNameText(state.profile.name)
                setEditing(true)
                setMsg(null)
              }}
              className={`grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-text ${focusRing}`}
            >
              <Pencil aria-hidden="true" className="size-4" />
              <span className="sr-only">Change your name</span>
            </button>
          </div>
        )}
        {msg && (
          <p
            role={msg.tone === 'error' ? 'alert' : 'status'}
            className={`mt-2 text-sm font-medium ${msg.tone === 'error' ? 'text-danger' : 'text-success'}`}
          >
            {msg.text}
          </p>
        )}

        <dl className="mt-5 grid grid-cols-3 gap-2">
          {stats.map(s => (
            <div key={s.label} className="flex flex-col-reverse rounded-2xl bg-surface-2 px-3 py-3 text-center">
              <dt className="text-xs text-muted">{s.label}</dt>
              <dd className="text-xl font-bold text-text tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

const MODULES: { key: ModuleKey; label: string; hint: string; Icon: LucideIcon; tone: string }[] = [
  { key: 'work', label: 'Work shifts', hint: 'Shows your shifts on Home and in the planner', Icon: Briefcase, tone: 'bg-pastel-3' },
  { key: 'planner', label: 'Planner', hint: 'Shows the Planner tab and Today on Home', Icon: CalendarDays, tone: 'bg-pastel-4' },
  { key: 'tasks', label: 'Tasks', hint: 'Shows Tasks, the checklist and task progress', Icon: ListChecks, tone: 'bg-pastel-2' },
  { key: 'goals', label: 'Savings goals', hint: 'Shows goals in Finance and on Home', Icon: Target, tone: 'bg-pastel-1' },
  { key: 'fitness', label: 'Fitness', hint: 'Shows the weight log and its graph on Home', Icon: Activity, tone: 'bg-pastel-3' },
  { key: 'wishlist', label: 'Wishlist', hint: 'Shows your wishlist and its note on Home', Icon: Gift, tone: 'bg-pastel-1' },
  { key: 'debts', label: 'Debts', hint: 'Counts debts in net worth and Coming up', Icon: HandCoins, tone: 'bg-pastel-1' },
  {
    key: 'investments',
    label: 'Investments',
    hint: 'Shows the Invest tab and counts holdings',
    Icon: LineChart,
    tone: 'bg-pastel-2',
  },
]

function ModuleSwitches() {
  const { state, setModule } = useOrby()
  return (
    <div className="flex flex-col">
      {MODULES.map(r => {
        const on = moduleOn(state.modules, r.key)
        return (
          <div key={r.key} className="flex min-h-14 items-center gap-3 px-3 py-2.5">
            <Tile Icon={r.Icon} tone={r.tone} />
            <div className="min-w-0 flex-1">
              <p id={`module-${r.key}`} className="font-semibold text-text">
                {r.label}
              </p>
              <p className="text-sm text-muted">{r.hint}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-labelledby={`module-${r.key}`}
              onClick={() => setModule(r.key, !on)}
              className={`relative h-7 w-12 shrink-0 rounded-pill transition-colors duration-300 ${on ? 'bg-accent' : 'bg-surface-2'} ${focusRing}`}
            >
              <span
                aria-hidden="true"
                className={`absolute top-0.5 left-0.5 size-6 rounded-full shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  on ? 'translate-x-5 bg-on-accent' : 'translate-x-0 bg-muted'
                }`}
              />
            </button>
          </div>
        )
      })}
      <p className="px-3 pt-1 pb-2 text-xs text-muted">Switch off anything you don&apos;t use. Turning a module off keeps its data.</p>
    </div>
  )
}
