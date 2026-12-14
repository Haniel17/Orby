'use client'

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { KeyRound, ScanFace } from 'lucide-react'
import { Logo } from '@/components/nav'
import { authClient } from '@/lib/auth-client'
import { LOCKED, UNLOCKED } from '@/lib/lock-events'

// Orby opens locked, every time (api/lock/route.ts). Face ID, Touch ID or the device passcode unlocks it; a password
// sign-in moments ago does too. The app and its data are not even loaded until then, and the server refuses data
// without the unlock. Once open, it locks again after a minute away, after 10 minutes without a touch, or when the
// server's unlock ends; while away it is covered, so the app switcher never shows money.

type Status = { user: string; hasPasskey: boolean; fresh: boolean }
type View = { phase: 'checking' } | { phase: 'offline' } | { phase: 'locked'; status: Status } | { phase: 'open' }

const AWAY_MS = 60_000
const IDLE_MS = 10 * 60_000
const RENEW_MS = 4 * 60_000 // the server's unlock lasts 15 minutes
const DEVICE_KEY = 'orby:lock-device' // the account whose passkey this device has used
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const primary = `flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-text text-base font-semibold text-bg transition-transform active:scale-[0.98] disabled:opacity-60 ${focusRing}`
const secondary = `min-h-12 w-full rounded-pill text-sm font-semibold text-muted disabled:opacity-60 ${focusRing}`

async function call(action: string, response?: unknown) {
  const res = await fetch('/api/lock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, response }),
    cache: 'no-store',
  })
  return { status: res.status, data: await res.json().catch(() => ({})) }
}

function deviceUser(): string | null {
  try {
    return localStorage.getItem(DEVICE_KEY)
  } catch {
    return null
  }
}
function rememberDevice(user: string) {
  try {
    localStorage.setItem(DEVICE_KEY, user)
  } catch {
    // Storage refused: this device just won't skip the set-up offer after a password sign-in.
  }
}

async function canUsePasskeys() {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

export function AppLock({ children }: { children: ReactNode }) {
  const [view, setView] = useState<View>({ phase: 'checking' })
  const [mounted, setMounted] = useState(false) // the app stays mounted under the lock once first opened
  const [covered, setCovered] = useState(false)
  const [supported, setSupported] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const phase = useRef<View['phase']>('checking')
  const autoTried = useRef(false)
  const lastActive = useRef(0)
  const lastRenew = useRef(0)

  useEffect(() => {
    phase.current = view.phase
  }, [view.phase])

  const open = useCallback(() => {
    lastActive.current = lastRenew.current = Date.now()
    setView({ phase: 'open' })
    setMounted(true)
    setCovered(false)
    setProblem('')
    window.dispatchEvent(new Event(UNLOCKED))
  }, [])

  const lock = useCallback(async () => {
    phase.current = 'checking'
    autoTried.current = false
    setView({ phase: 'checking' })
    setProblem('')
    try {
      const { status, data } = await call('lock')
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- signed out: leave the app
      if (status === 401) return window.location.assign('/sign-in')
      if (status !== 200) throw new Error()
      setView({ phase: 'locked', status: data as Status })
    } catch {
      setView({ phase: 'offline' })
    }
  }, [])

  const withPasskey = useCallback(
    async (kind: 'register' | 'unlock', user: string, auto = false) => {
      setBusy(true)
      setProblem('')
      try {
        const options = await call(`${kind}-options`)
        if (options.status !== 200) throw new Error(options.data.error ?? 'Try again.')
        const response =
          kind === 'register'
            ? await startRegistration({ optionsJSON: options.data })
            : await startAuthentication({ optionsJSON: options.data })
        const done = await call(kind, response)
        if (done.status !== 200) throw new Error(done.data.error ?? 'Try again.')
        rememberDevice(user)
        open()
      } catch (e) {
        const name = (e as Error).name
        if (name === 'InvalidStateError') {
          // Setting up on a device that already holds this person's passkey (synced from another of their devices).
          rememberDevice(user)
          setView(v => (v.phase === 'locked' ? { phase: 'locked', status: { ...v.status, hasPasskey: true, fresh: false } } : v))
          setProblem('This device already has your passkey. Tap Unlock.')
        } else if (kind === 'unlock' && !auto && (name === 'NotAllowedError' || name === 'AbortError')) {
          // Signed in with a password moments ago on a device that may not hold the passkey yet: offer to set it up here.
          setView(v => (v.phase === 'locked' && v.status.fresh ? { phase: 'locked', status: { ...v.status, hasPasskey: false } } : v))
          setProblem('Cancelled, or this device doesn’t have your passkey yet.')
        } else if (!auto)
          setProblem(
            name === 'NotAllowedError' || name === 'AbortError'
              ? 'Cancelled or timed out. Try again when you’re ready.'
              : name === 'NotSupportedError'
                ? 'This device can’t use Face ID, Touch ID or a passcode here. Use your password instead.'
                : (e as Error).message || 'Try again.',
          )
      } finally {
        setBusy(false)
      }
    },
    [open],
  )

  // A password sign-in moments ago unlocks at once; otherwise this signs out, for the password to be typed again.
  const withPassword = useCallback(async () => {
    setBusy(true)
    const r = await call('password').catch(() => null)
    if (r?.status === 200 || r === null) {
      setBusy(false)
      if (r === null) return setProblem('Can’t reach Orby. Check your connection, then try again.')
      return open()
    }
    await authClient.signOut().catch(() => null)
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- signed out: a full load of the sign-in page
    window.location.assign(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`)
  }, [open])

  // Every open starts locked: any unlock left on the server from before is ended first.
  useEffect(() => {
    canUsePasskeys().then(setSupported)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first check with the server
    void lock()
  }, [lock])

  // No screen to get past when it can be helped: straight in after a password sign-in on a device already set up (or
  // one that can't use passkeys); Face ID / Touch ID starts by itself whenever the account has a passkey, even right
  // after a password sign-in; and a new account's set-up starts by itself, so it is done once. Some browsers (older
  // iPhones, or a second try without reloading) insist on a tap first: the attempt then fails quietly and a tap
  // anywhere starts it.
  useEffect(() => {
    if (view.phase !== 'locked' || supported === null || autoTried.current) return
    autoTried.current = true
    const { status } = view
    const known = deviceUser() === status.user
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server's answer decides the first step
    if (status.fresh && (known || !supported)) void withPassword()
    else if (supported && status.hasPasskey) void withPasskey('unlock', status.user, true)
    else if (supported && status.fresh) void withPasskey('register', status.user, true)
  }, [view, supported, withPassword, withPasskey])

  // A tap anywhere on the lock screen starts Face ID, or its set-up (the buttons keep their own jobs).
  const tapToUnlock =
    view.phase === 'locked' && supported && (view.status.hasPasskey || view.status.fresh) && !busy
      ? (e: MouseEvent) => {
          if (!(e.target as HTMLElement).closest('button'))
            void withPasskey(view.status.hasPasskey ? 'unlock' : 'register', view.status.user)
        }
      : undefined

  // Away: covered at once; back within a minute, uncovered; later than that, locked.
  useEffect(() => {
    let hiddenAt = 0
    const onChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        if (phase.current === 'open') setCovered(true)
        return
      }
      if (phase.current !== 'open') return
      if (Date.now() - hiddenAt >= AWAY_MS) return void lock()
      setCovered(false)
      lastActive.current = Date.now()
    }
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) onChange() // back from the browser's page cache
    }
    // A data request found the server's unlock gone (lib/lock-events.ts).
    const onLocked = () => {
      if (phase.current === 'open') void lock()
    }
    const onActive = () => {
      lastActive.current = Date.now()
    }
    document.addEventListener('visibilitychange', onChange)
    window.addEventListener('pageshow', onShow)
    window.addEventListener(LOCKED, onLocked)
    window.addEventListener('pointerdown', onActive, { passive: true })
    window.addEventListener('keydown', onActive)
    return () => {
      document.removeEventListener('visibilitychange', onChange)
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener(LOCKED, onLocked)
      window.removeEventListener('pointerdown', onActive)
      window.removeEventListener('keydown', onActive)
    }
  }, [lock])

  // While open and in view: lock after 10 idle minutes, and keep the server's unlock going otherwise.
  useEffect(() => {
    if (view.phase !== 'open') return
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      const now = Date.now()
      if (now - lastActive.current >= IDLE_MS) return void lock()
      if (now - lastRenew.current < RENEW_MS) return
      lastRenew.current = now
      call('renew').then(
        r => {
          if (r.status === 423) void lock()
        },
        () => {}, // offline: the next tick tries again
      )
    }, 30_000)
    return () => clearInterval(t)
  }, [view.phase, lock])

  const shut = view.phase !== 'open' || covered
  return (
    <>
      {mounted && (
        <div className="contents" inert={shut} aria-hidden={shut || undefined}>
          {children}
        </div>
      )}
      {shut && (
        <div
          role={view.phase === 'open' ? undefined : 'dialog'}
          aria-modal={view.phase === 'open' ? undefined : true}
          aria-label="Orby is locked"
          aria-busy={view.phase === 'checking' || undefined}
          onClick={tapToUnlock}
          className="fixed inset-0 z-[200] grid place-items-center overflow-y-auto bg-bg px-6 py-10 text-text"
        >
          <div className="flex w-full max-w-sm flex-col items-center gap-6 text-center">
            <Logo size={72} />
            {view.phase === 'offline' && (
              <>
                <Words title="Can’t reach Orby" text="Check your connection, then try again." />
                <button type="button" onClick={() => void lock()} className={primary}>
                  Try again
                </button>
              </>
            )}
            {view.phase === 'locked' && (
              <LockedActions
                status={view.status}
                supported={supported}
                busy={busy}
                problem={problem}
                onPasskey={kind => void withPasskey(kind, view.status.user)}
                onPassword={() => void withPassword()}
              />
            )}
          </div>
        </div>
      )}
    </>
  )
}

function Words({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted">{text}</p>
    </div>
  )
}

function LockedActions({
  status,
  supported,
  busy,
  problem,
  onPasskey,
  onPassword,
}: {
  status: Status
  supported: boolean | null
  busy: boolean
  problem: string
  onPasskey: (kind: 'register' | 'unlock') => void
  onPassword: () => void
}) {
  if (supported === null) return null
  const ways = 'Face ID, Touch ID, fingerprint or your device passcode'
  const unlock = supported && status.hasPasskey
  const [title, text] = !supported
    ? ['Sign in to open Orby', 'This device can’t use Face ID, Touch ID or a passcode here, so Orby asks for your password each time.']
    : unlock
      ? ['Orby is locked', `Unlock with ${ways}. If it doesn’t start by itself, tap anywhere.`]
      : ['Protect your money', `Orby will ask for ${ways} each time it opens on this device.`]
  return (
    <>
      <Words title={title} text={text} />
      {problem && (
        <p role="alert" className="text-sm font-medium text-danger">
          {problem}
        </p>
      )}
      <div className="flex w-full flex-col gap-2">
        {supported && (
          <button type="button" disabled={busy} onClick={() => onPasskey(unlock ? 'unlock' : 'register')} className={primary}>
            <ScanFace aria-hidden="true" className="size-5" strokeWidth={1.75} />
            {busy ? 'One moment…' : unlock ? 'Unlock' : 'Set up'}
          </button>
        )}
        <button type="button" disabled={busy} onClick={onPassword} className={supported ? secondary : primary}>
          {!supported && <KeyRound aria-hidden="true" className="size-5" strokeWidth={1.75} />}
          {!supported ? 'Sign in with password' : status.fresh ? 'Not now' : 'Use password instead'}
        </button>
      </div>
    </>
  )
}
