'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Delete, Fingerprint, Lock, LockOpen, X, type LucideIcon } from 'lucide-react'
import { Mark } from '@/components/mark'
import {
  AFTER_CHOICES,
  addBiometrics,
  canUseBiometrics,
  checkBiometrics,
  LOCK_KEY,
  lockDue,
  makeLock,
  MAX_TRIES,
  pinMatches,
  LOCK_CRED_KEY,
  readLock,
  WAIT_MS,
  type LockSettings,
} from '@/lib/app-lock'
import { authClient } from '@/lib/auth-client'
import { forgetThisDevice } from '@/lib/saved-state'
import { useOrbyOptional } from '@/lib/store'
import { useLinger } from '@/lib/use-linger'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const TRIES_KEY = 'orby:lock-tries'
const RESET_KEY = 'orby:lock-reset' // set by Forgot PIN before signing out
const LOCK_LEAVE_MS = 560 // matches .lock-screen[data-lock='leave'] in globals.css
const afterLabel = (s: number) => (s === 0 ? 'locks right away' : s < 120 ? 'locks after 1 min' : `locks after ${s / 60} min`)

// This device's Face ID credential, followed across tabs (storage) and this tab's own changes (the orby:lock event).
const subscribe = (cb: () => void) => {
  addEventListener('storage', cb)
  addEventListener('orby:lock', cb)
  return () => {
    removeEventListener('storage', cb)
    removeEventListener('orby:lock', cb)
  }
}
// The account's lock, with this device's Face ID added; null when there is no lock (or before the account loads,
// while the opening animation still covers everything).
function useLockSettings(): LockSettings | null {
  const lock = useOrbyOptional()?.state.lock
  const cred = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(LOCK_CRED_KEY),
    () => null,
  )
  return useMemo(() => (lock ? { ...lock, ...(cred ? { cred } : {}) } : null), [lock, cred])
}
// Saves a change made in Settings: the PIN to the account (every device), Face ID to this device. The event keeps
// the app unlocked, since the change was made by the person already in it.
function useSaveLock() {
  const orby = useOrbyOptional()
  return (s: LockSettings | null) => {
    if (s?.cred) localStorage.setItem(LOCK_CRED_KEY, s.cred)
    else localStorage.removeItem(LOCK_CRED_KEY)
    orby?.setLock(s && { v: 1, salt: s.salt, hash: s.hash, len: s.len, after: s.after })
    dispatchEvent(new Event('orby:lock'))
  }
}

// Wrong tries survive a reload, so reloading is no way round the wait.
function readTries(): { n: number; until: number } {
  try {
    const t = JSON.parse(localStorage.getItem(TRIES_KEY) ?? '{}')
    return { n: Number(t.n) || 0, until: Number(t.until) || 0 }
  } catch {
    return { n: 0, until: 0 }
  }
}
function saveTries(t: { n: number; until: number } | null) {
  if (t) localStorage.setItem(TRIES_KEY, JSON.stringify(t))
  else localStorage.removeItem(TRIES_KEY)
}

// Everything in the app sits behind this. Locked when Orby opens, and again after being away for the chosen time.
export function AppLock({ children }: { children: ReactNode }) {
  const settings = useLockSettings()
  const [open, setOpen] = useState(false)
  const hiddenAt = useRef<number | null>(null)
  const after = settings?.after ?? 0

  // A lock made before the PIN was saved with the account lives only on the device it was made on: move it into the
  // account once (marked moved, so turning the lock off elsewhere never brings it back). After "Forgot PIN" and
  // signing in again with the password, the old PIN is cleared.
  const orby = useOrbyOptional()
  const ready = orby !== null
  const hasLock = Boolean(orby?.state.lock)
  const setLock = orby?.setLock
  useEffect(() => {
    if (!ready || !setLock) return
    if (localStorage.getItem(RESET_KEY)) {
      localStorage.removeItem(RESET_KEY)
      return setLock(null)
    }
    const old = readLock()
    if (!old || old.moved) return
    if (!hasLock) setLock({ v: 1, salt: old.salt, hash: old.hash, len: old.len, after: old.after })
    if (old.cred) localStorage.setItem(LOCK_CRED_KEY, old.cred)
    localStorage.setItem(LOCK_KEY, JSON.stringify({ ...old, moved: true }))
  }, [ready, hasLock, setLock])

  // Turning the lock on or changing it in Settings happens while unlocked: stay unlocked.
  useEffect(() => {
    const keep = () => setOpen(true)
    addEventListener('orby:lock', keep)
    return () => removeEventListener('orby:lock', keep)
  }, [])
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now()
      else if (lockDue(hiddenAt.current, Date.now(), after)) setOpen(false)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [after])

  const locked = settings !== null && !open
  // Stays up while it opens out of the way (globals.css .lock-screen[data-lock='leave']).
  const shown = useLinger(locked, LOCK_LEAVE_MS)
  return (
    <>
      {shown && settings && <LockScreen settings={settings} leaving={!locked} onUnlock={() => setOpen(true)} />}
      {/* Invisible rather than removed, so the page keeps its place (and scroll) for when it unlocks. */}
      <div inert={locked} data-locked={locked || undefined} aria-hidden={locked || undefined} className={locked ? 'invisible' : undefined}>
        {children}
      </div>
    </>
  )
}

function LockScreen({ settings, leaving, onUnlock }: { settings: LockSettings; leaving: boolean; onUnlock: () => void }) {
  const orby = useOrbyOptional()
  const [error, setError] = useState('')
  const [until, setUntil] = useState(() => readTries().until)
  const [now, setNow] = useState(() => Date.now())
  const waiting = until > now
  const done = useCallback(() => {
    saveTries(null)
    onUnlock()
  }, [onUnlock])

  const bio = useCallback(async () => {
    if (settings.cred && (await checkBiometrics(settings.cred))) done()
  }, [settings.cred, done])
  // Face ID or the fingerprint straight away; browsers that want a tap first get the button below.
  // Asked once the opening animation is on its way out, so the prompt never pops up over the Orby intro.
  const asked = useRef(false)
  useEffect(() => {
    const ask = () => {
      if (asked.current) return
      asked.current = true
      void bio()
    }
    if (!document.querySelector(".splash[data-splash='show']")) return ask()
    addEventListener('orby:splash-leave', ask)
    return () => removeEventListener('orby:splash-leave', ask)
  }, [bio])
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [waiting])

  const check = async (pin: string) => {
    if (readTries().until > Date.now()) return false
    if (await pinMatches(pin, settings)) {
      done()
      return true
    }
    const n = readTries().n + 1
    if (n >= MAX_TRIES) {
      const wait = Date.now() + WAIT_MS
      saveTries({ n: 0, until: wait })
      setUntil(wait)
      setNow(Date.now())
      setError('')
    } else {
      saveTries({ n, until: 0 })
      setError(`Wrong PIN. ${MAX_TRIES - n} ${MAX_TRIES - n === 1 ? 'try' : 'tries'} left.`)
    }
    return false
  }
  const forgot = async () => {
    if (!window.confirm('Sign out to reset your PIN? Sign in again with your email and password, then set a new one.')) return
    await orby?.saveNow().catch(() => {})
    await authClient.signOut().catch(() => {})
    forgetThisDevice()
    localStorage.setItem(RESET_KEY, '1') // cleared once the password has been used to sign in again (AppLock)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops the account's data from memory
    window.location.assign('/sign-in')
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-title"
      data-lock={leaving ? 'leave' : 'show'}
      inert={leaving}
      className="lock-screen fixed inset-0 z-[90] flex flex-col items-center justify-center-safe gap-[min(2rem,3dvh)] overflow-y-auto bg-bg px-6 py-6 text-text"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        <Mark size={56} />
        <h1 id="lock-title" className="text-2xl font-semibold tracking-tight">
          Orby is locked
        </h1>
        <p className={`text-sm ${error && !waiting ? 'text-danger' : 'text-muted'}`} aria-live="polite">
          {waiting ? `Too many tries. Try again in ${Math.ceil((until - now) / 1000)} s.` : error || 'Enter your PIN'}
        </p>
      </div>
      <PinPad len={settings.len} onDone={check} disabled={waiting} />
      <div className="flex flex-col items-center gap-2">
        {settings.cred && (
          <button
            type="button"
            onClick={bio}
            className={`inline-flex h-11 items-center gap-2 rounded-pill bg-surface px-5 text-sm font-semibold ${focusRing}`}
          >
            <Fingerprint aria-hidden="true" className="size-5" />
            Use Face ID or fingerprint
          </button>
        )}
        <button
          type="button"
          onClick={forgot}
          className={`rounded-pill px-4 py-2 text-sm font-medium text-muted hover:text-text ${focusRing}`}
        >
          Forgot PIN?
        </button>
      </div>
    </div>
  )
}

// Dots for the digits so far and a phone-style keypad; a keyboard works too. `onDone` gets the full PIN and answers
// whether it was right; a wrong one shakes the dots and clears them.
function PinPad({
  len,
  onDone,
  disabled = false,
}: {
  len: number
  onDone: (pin: string) => Promise<boolean> | boolean
  disabled?: boolean
}) {
  const [pin, setPin] = useState('')
  const [shake, setShake] = useState(0)
  const busy = useRef(false)
  const pinRef = useRef('')
  const press = useCallback(
    (k: string) => {
      if (disabled || busy.current) return
      const next = k === 'back' ? pinRef.current.slice(0, -1) : (pinRef.current + k).slice(0, len)
      pinRef.current = next
      setPin(next)
      if (k === 'back' || next.length < len) return
      busy.current = true
      void Promise.resolve(onDone(next)).then(ok => {
        busy.current = false
        if (ok) return
        pinRef.current = ''
        setPin('')
        setShake(s => s + 1)
      })
    },
    [disabled, len, onDone],
  )
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') press('back')
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [press])

  // Sized by the screen's height too, so the whole pad fits a small phone without scrolling.
  const key = `grid size-[min(4.5rem,10dvh)] place-items-center rounded-full text-2xl font-medium tabular-nums transition-[background-color,scale] active:scale-90 disabled:opacity-40 ${focusRing}`
  return (
    <div className="flex flex-col items-center gap-[min(2rem,3dvh)]">
      <div
        key={shake}
        role="img"
        aria-label={`${pin.length} of ${len} digits entered`}
        className={`flex gap-4 ${shake ? 'pin-shake' : ''}`}
      >
        {Array.from({ length: len }, (_, i) => (
          <span
            key={i}
            className={`size-3.5 rounded-full border-2 border-text transition-[background-color,scale] duration-150 ${i < pin.length ? 'scale-110 bg-text' : ''}`}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-x-6 gap-y-[min(1rem,1.6dvh)]">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
          <button key={d} type="button" disabled={disabled} onClick={() => press(d)} className={`${key} bg-surface hover:bg-surface-2`}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" disabled={disabled} onClick={() => press('0')} className={`${key} bg-surface hover:bg-surface-2`}>
          0
        </button>
        <button type="button" disabled={disabled} onClick={() => press('back')} className={`${key} text-muted hover:bg-surface`}>
          <Delete aria-hidden="true" className="size-6" />
          <span className="sr-only">Delete</span>
        </button>
      </div>
    </div>
  )
}

// Settings › Security: turn the lock on, choose when it locks again, add Face ID or a fingerprint, change the PIN.
export function AppLockRow({ Tile }: { Tile: (p: { Icon: LucideIcon; tone: string }) => ReactNode }) {
  const settings = useLockSettings()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const shown = useLinger(open)
  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
    if (!open && d?.open) d.close()
  }, [open])
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Tile Icon={settings ? Lock : LockOpen} tone="bg-pastel-2" />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text">App lock</span>
        <span className="block truncate text-sm text-muted">
          {settings ? `On · ${settings.cred ? 'PIN or Face ID' : 'PIN'} · ${afterLabel(settings.after)}` : 'Off'}
        </span>
      </span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex min-h-10 shrink-0 items-center rounded-pill bg-surface-2 px-4 text-sm font-semibold text-text ${focusRing}`}
      >
        {settings ? 'Manage' : 'Set up'}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        aria-labelledby="lock-settings-title"
        className="sheet m-0 max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border-0 bg-surface p-0 text-text inset-x-0 top-auto bottom-0 backdrop:bg-black/60 md:inset-0 md:m-auto md:h-fit md:max-w-md md:rounded-card"
      >
        {shown && <LockSettingsForm settings={settings} onDone={() => setOpen(false)} />}
      </dialog>
    </div>
  )
}

type Step = { kind: 'menu' } | { kind: 'new'; len: number } | { kind: 'confirm'; pin: string } | { kind: 'verify'; then: 'off' | 'change' }

function LockSettingsForm({ settings, onDone }: { settings: LockSettings | null; onDone: () => void }) {
  const saveLock = useSaveLock()
  const [step, setStep] = useState<Step>(settings ? { kind: 'menu' } : { kind: 'new', len: 4 })
  const [error, setError] = useState('')
  const [bioReady, setBioReady] = useState(false)
  useEffect(() => {
    void canUseBiometrics().then(setBioReady)
  }, [])

  const head = (title: string, sub: string) => (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 id="lock-settings-title" className="text-xl font-semibold">
          {title}
        </h2>
        <p className={`mt-0.5 text-sm ${error ? 'text-danger' : 'text-muted'}`} aria-live="polite">
          {error || sub}
        </p>
      </div>
      <button type="button" onClick={onDone} className={`grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 ${focusRing}`}>
        <X aria-hidden="true" className="size-5" />
        <span className="sr-only">Close</span>
      </button>
    </div>
  )

  if (step.kind === 'new')
    return (
      <div className="flex flex-col gap-6 p-6">
        {head('Choose a PIN', `${step.len} digits you'll enter to open Orby on this device.`)}
        <PinPad
          key={`new-${step.len}`}
          len={step.len}
          onDone={pin => {
            setError('')
            setStep({ kind: 'confirm', pin })
            return true
          }}
        />
        <button
          type="button"
          onClick={() => setStep({ kind: 'new', len: step.len === 4 ? 6 : 4 })}
          className={`self-center rounded-pill px-4 py-2 text-sm font-medium text-muted hover:text-text ${focusRing}`}
        >
          Use {step.len === 4 ? '6' : '4'} digits instead
        </button>
      </div>
    )

  if (step.kind === 'confirm')
    return (
      <div className="flex flex-col gap-6 p-6">
        {head('Enter it again', 'To be sure it is the one you meant.')}
        <PinPad
          key="confirm"
          len={step.pin.length}
          onDone={async pin => {
            if (pin !== step.pin) {
              setError("Those didn't match. Choose a PIN again.")
              setStep({ kind: 'new', len: step.pin.length })
              return false
            }
            const next = await makeLock(pin, settings?.after ?? 60)
            saveLock(settings?.cred ? { ...next, cred: settings.cred } : next)
            setError('')
            setStep({ kind: 'menu' })
            return true
          }}
        />
      </div>
    )

  if (step.kind === 'verify' || !settings)
    return (
      <div className="flex flex-col gap-6 p-6">
        {head('Enter your PIN', step.kind === 'verify' && step.then === 'off' ? 'To turn the app lock off.' : 'To choose a new one.')}
        <PinPad
          key="verify"
          len={settings?.len ?? 4}
          onDone={async pin => {
            if (!settings || !(await pinMatches(pin, settings))) {
              setError('Wrong PIN.')
              return false
            }
            setError('')
            if (step.kind === 'verify' && step.then === 'off') {
              saveLock(null)
              onDone()
            } else setStep({ kind: 'new', len: settings.len })
            return true
          }}
        />
      </div>
    )

  const toggleBio = async () => {
    setError('')
    if (settings.cred) {
      const rest = { ...settings }
      delete rest.cred
      return saveLock(rest)
    }
    try {
      saveLock({ ...settings, cred: await addBiometrics() })
    } catch {
      setError("Face ID or fingerprint wasn't set up. You can try again.")
    }
  }
  const on = Boolean(settings.cred)
  return (
    <div className="flex flex-col gap-5 p-6">
      {head('App lock', 'Orby asks for your PIN before it opens, on every device you sign in on.')}
      {bioReady && (
        <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-4">
          <Fingerprint aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span id="lock-bio" className="block text-sm font-semibold">
              Face ID or fingerprint
            </span>
            <span className="block text-xs text-muted">Unlock without typing the PIN.</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="lock-bio"
            onClick={toggleBio}
            className={`relative h-7 w-12 shrink-0 rounded-pill transition-colors duration-300 ${on ? 'bg-accent' : 'bg-surface'} ${focusRing}`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0.5 left-0.5 size-6 rounded-full shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                on ? 'translate-x-5 bg-on-accent' : 'translate-x-0 bg-muted'
              }`}
            />
          </button>
        </div>
      )}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Lock again when away</legend>
        <div className="grid grid-cols-3 gap-1 rounded-pill bg-surface-2 p-1">
          {AFTER_CHOICES.map(a => (
            <button
              key={a}
              type="button"
              aria-pressed={settings.after === a}
              onClick={() => saveLock({ ...settings, after: a })}
              className={`min-h-10 rounded-pill px-2 text-sm font-semibold transition-colors ${focusRing} ${
                settings.after === a ? 'bg-surface text-text shadow-sm' : 'text-muted hover:text-text'
              }`}
            >
              {a === 0 ? 'Right away' : a === 60 ? '1 min' : '5 min'}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => setStep({ kind: 'verify', then: 'change' })}
          className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold ${focusRing}`}
        >
          Change PIN
        </button>
        <button
          type="button"
          onClick={() => setStep({ kind: 'verify', then: 'off' })}
          className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold text-danger ${focusRing}`}
        >
          Turn off
        </button>
      </div>
      <button type="button" onClick={onDone} className={`rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent ${focusRing}`}>
        Done
      </button>
    </div>
  )
}
