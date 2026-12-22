'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  Activity,
  Bell,
  Briefcase,
  CalendarDays,
  ListChecks,
  Check,
  ChevronRight,
  Download,
  Gift,
  HandCoins,
  LineChart,
  Orbit,
  Palette,
  Puzzle,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkle,
  Target,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '@/components/avatar'
import { ExportCsvButton } from '@/components/export-csv-button'
import { BackupRow, DeleteAccountRow, LegalRow } from '@/components/privacy-rows'
import { ScheduleEditor } from '@/components/schedule-editor'
import { authClient } from '@/lib/auth-client'
import { AppLockRow } from '@/components/app-lock'
import { moduleOn, type ModuleKey } from '@/lib/sample-data'
import { useOrby } from '@/lib/store'
import { Select } from '@/components/select'
import { isLanguage, LANGUAGES } from '@/lib/languages'
import { LOOKS, THEMES } from '@/lib/themes'
import { useLinger } from '@/lib/use-linger'

export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'

// A titled group of rows or controls, as in a phone's own settings.
export function Group({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="min-w-0 scroll-mt-6">
      <h2 id={`${id}-heading`} className="mb-2 px-1 text-sm font-semibold text-muted">
        {title}
      </h2>
      <div className="rounded-card bg-surface p-2">{children}</div>
    </section>
  )
}

// A coloured icon tile, so each row can be found at a glance.
export function Tile({ Icon, tone }: { Icon: LucideIcon; tone: string }) {
  return (
    <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-xl text-on-pastel ${tone}`}>
      <Icon className="size-[1.125rem]" />
    </span>
  )
}

export function LinkRow({
  href,
  Icon,
  tone,
  label,
  detail,
}: {
  href: string
  Icon: LucideIcon
  tone: string
  label: string
  detail: string
}) {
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
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">Settings</h1>
      <Link
        href="/profile"
        className={`flex min-w-0 items-center gap-4 rounded-card bg-surface p-4 transition-colors hover:bg-surface-2 ${focusRing}`}
      >
        <Avatar size={56} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold text-text">{state.profile.name || 'Your profile'}</span>
          <span className="block truncate text-sm text-muted">Picture, name, sign out</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted" />
      </Link>
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <Group id="appearance" title="Appearance">
            <AppearanceRow />
          </Group>
          <Group id="language" title="Language">
            <LanguageRow />
          </Group>
          <Group id="notifications" title="Notifications">
            <EmailRemindersRow />
          </Group>
          {moduleOn(state.modules, 'work') && (
            <Group id="work-schedule" title="Work schedule">
              <div className="flex flex-col gap-4 p-3">
                <div className="flex items-center gap-3">
                  <Tile Icon={Briefcase} tone="bg-pastel-3" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-text">Your shifts</span>
                    <span className="block text-sm text-muted">Shown in the planner</span>
                  </span>
                </div>
                <ScheduleEditor />
              </div>
            </Group>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Group id="modules" title="Modules">
            <ModuleSwitches />
          </Group>
          <Group id="account" title="Security and account">
            <AppLockRow Tile={Tile} />
            <SetupAgainRow />
            <AdminRow />
            <StartFreshRow />
            <DeleteAccountRow Tile={Tile} />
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
            <BackupRow Tile={Tile} />
            <LegalRow Tile={Tile} />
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
export function EmailRemindersRow() {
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

// The look in use, and a button to all the others in a sheet, which changes along with the app as they are tapped.
function AppearanceRow() {
  const theme = useOrby().state.theme ?? 'light'
  const [open, setOpen] = useState(false)
  const shown = useLinger(open)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
    if (!open && d?.open) d.close()
  }, [open])
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={Palette} tone="bg-pastel-2" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">Theme</span>
        <span className="block truncate text-sm text-muted">{theme === 'system' ? 'System' : LOOKS[theme].label}</span>
      </span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-10 shrink-0 items-center rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
      >
        All themes
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        aria-labelledby="themes-title"
        className="sheet inset-x-0 top-auto bottom-0 m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border-0 bg-surface p-0 text-text backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-xl md:rounded-card"
      >
        {shown && (
          <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between gap-3 p-3 pb-1">
              <h2 id="themes-title" className="text-xl font-semibold">
                Themes
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={`grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 ${focusRing}`}
              >
                <X aria-hidden="true" className="size-5" />
                <span className="sr-only">Close</span>
              </button>
            </div>
            <ThemePicker />
          </div>
        )}
      </dialog>
    </div>
  )
}

// Every look as a small preview of itself, plus the phone's own light or dark; saved with the account (ThemeSync
// applies it).
export function ThemePicker() {
  const { state, setTheme } = useOrby()
  const current = state.theme ?? 'light'
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-2 gap-3 p-3 min-[480px]:grid-cols-4">
      {THEMES.map(theme => {
        const on = current === theme
        // System shows both of the looks it switches between.
        const shown = theme === 'system' ? [LOOKS.light, LOOKS.dark] : [LOOKS[theme]]
        return (
          <button
            key={theme}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setTheme(theme)}
            className={`flex min-w-0 flex-col gap-2 rounded-2xl p-1.5 text-left transition-colors hover:bg-surface-2 ${on ? 'bg-surface-2' : ''} ${focusRing}`}
          >
            <span
              aria-hidden="true"
              className={`flex aspect-[4/3] w-full overflow-hidden rounded-xl ring-1 ring-border ${on ? 'outline-2 outline-offset-2 outline-accent' : ''}`}
            >
              {shown.map(({ label, swatch: [bg, card, accent, one, two] }) => (
                <span key={label} className="flex min-w-0 flex-1 flex-col justify-end gap-1.5 p-2" style={{ background: bg }}>
                  <span className="h-1.5 w-1/2 rounded-full" style={{ background: accent }} />
                  <span className="flex flex-1 gap-1.5">
                    <span className="flex-1 rounded-md" style={{ background: one }} />
                    <span className="flex-1 rounded-md" style={{ background: two }} />
                  </span>
                  <span className="h-1/3 rounded-md" style={{ background: card }} />
                </span>
              ))}
            </span>
            <span className="flex items-center justify-between gap-1 px-1 pb-0.5 text-sm font-semibold text-text">
              {theme === 'system' ? 'System' : LOOKS[theme].label}
              {on && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// English, or Orby's main words in another language (LanguageSync shows them).
export function LanguageRow() {
  const { state, setLanguage } = useOrby()
  return (
    <div className="flex flex-col gap-2 p-3">
      <Select
        value={state.language ?? 'en'}
        options={[{ value: 'en', label: 'English' }, ...Object.entries(LANGUAGES).map(([value, label]) => ({ value, label }))]}
        onChange={v => setLanguage(isLanguage(v) ? v : null)}
        label="Language"
        className={`w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text ${focusRing}`}
      />
      <p className="px-1 text-sm text-muted">
        Changes the main words, like pages, buttons and categories. The rest stays in English for now.
      </p>
    </div>
  )
}

// The steps a new account starts with (setup.tsx), with the current choices filled in. Also where payday is changed.
function SetupAgainRow() {
  const { setSetup } = useOrby()
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={SlidersHorizontal} tone="bg-pastel-3" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">Set up Orby</span>
        <span className="block text-sm text-muted">Features, look, payday and lock, step by step</span>
      </span>
      <button
        type="button"
        onClick={() => setSetup('again')}
        className={`inline-flex min-h-10 shrink-0 items-center rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
      >
        Open
      </button>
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

export const MODULES: { key: ModuleKey; label: string; hint: string; Icon: LucideIcon; tone: string }[] = [
  { key: 'work', label: 'Work shifts', hint: 'Your shifts, in the planner', Icon: Briefcase, tone: 'bg-pastel-3' },
  { key: 'planner', label: 'Planner', hint: 'Your calendar and what’s next', Icon: CalendarDays, tone: 'bg-pastel-4' },
  { key: 'tasks', label: 'Tasks', hint: 'To-dos and a daily checklist', Icon: ListChecks, tone: 'bg-pastel-2' },
  { key: 'goals', label: 'Savings goals', hint: 'Save for things, alone or together', Icon: Target, tone: 'bg-pastel-1' },
  { key: 'fitness', label: 'Fitness', hint: 'Your weight and your goal', Icon: Activity, tone: 'bg-pastel-3' },
  { key: 'wishlist', label: 'Wishlist', hint: 'Things you want to buy', Icon: Gift, tone: 'bg-pastel-1' },
  { key: 'orbit', label: 'Orbit', hint: 'Water, habits, sleep and more, on a dial', Icon: Orbit, tone: 'bg-pastel-2' },
  { key: 'trail', label: 'Trail', hint: 'A new puzzle every day', Icon: Puzzle, tone: 'bg-pastel-4' },
  { key: 'debts', label: 'Debts', hint: 'What you owe, in your net worth', Icon: HandCoins, tone: 'bg-pastel-1' },
  {
    key: 'investments',
    label: 'Investments',
    hint: 'Stocks, funds and deposits',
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
