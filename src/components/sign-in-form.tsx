'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { authClient } from '@/lib/auth-client'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const field = `w-full rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing}`

// Only a path on this site, so a crafted link cannot send someone elsewhere after signing in.
function safeNext(next: string | null): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/home'
}

export function SignInForm() {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const signUp = mode === 'sign-up'

  // Going back to this page from the app restores it from the browser's cache with the button still busy; reset it.
  useEffect(() => {
    const reset = (e: PageTransitionEvent) => e.persisted && setBusy(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const name = String(form.get('name') ?? '').trim()
    if (signUp && !name) return setError('Enter your name.')
    if (!email) return setError('Enter your email.')
    if (password.length < 8) return setError('Use a password of at least 8 characters.')
    setBusy(true)
    setError(null)
    // A dropped connection on a phone must not leave the button on "One moment…" forever.
    const fetchOptions = { signal: AbortSignal.timeout(20_000) }
    let error: { status: number; message?: string } | null
    try {
      ;({ error } = signUp
        ? await authClient.signUp.email({ email, password, name, fetchOptions })
        : await authClient.signIn.email({ email, password, fetchOptions }))
    } catch {
      error = { status: 0, message: 'Could not reach Orby. Check your connection and try again.' }
    }
    if (error) {
      setBusy(false)
      return setError(
        error.status === 429
          ? 'Too many tries. Wait a minute, then try again.'
          : (error.message ?? 'That did not work. Check your details and try again.'),
      )
    }
    // A full load, so the app starts fresh with this account's data.
    window.location.assign(safeNext(new URLSearchParams(window.location.search).get('next')))
  }

  return (
    <div className="w-full max-w-sm">
      <div role="tablist" aria-label="Sign in or create an account" className="mb-6 flex gap-1 rounded-pill bg-surface p-1">
        {(['sign-in', 'sign-up'] as const).map(m => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m)
              setError(null)
            }}
            className={`min-h-11 flex-1 rounded-pill text-sm font-semibold transition-colors ${mode === m ? 'bg-surface-2 text-text' : 'text-muted'} ${focusRing}`}
          >
            {m === 'sign-in' ? 'Sign in' : 'Create account'}
          </button>
        ))}
      </div>

      <form noValidate onSubmit={submit} className="flex flex-col gap-4">
        {signUp && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="name" className="text-sm font-medium text-text">
              Your name
            </label>
            <input id="name" name="name" autoComplete="name" maxLength={60} className={field} />
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-sm font-medium text-text">
            Email
          </label>
          <input id="email" name="email" type="email" inputMode="email" autoComplete="email" className={field} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium text-text">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={signUp ? 'new-password' : 'current-password'}
              maxLength={128}
              aria-describedby={signUp ? 'password-hint' : undefined}
              className={`${field} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(s => !s)}
              className={`absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted ${focusRing}`}
            >
              {showPassword ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
              <span className="sr-only">{showPassword ? 'Hide password' : 'Show password'}</span>
            </button>
          </div>
          {signUp && (
            <p id="password-hint" className="text-xs text-muted">
              At least 8 characters.
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className={`mt-2 min-h-12 rounded-pill bg-text text-base font-semibold text-bg transition-transform active:scale-[0.98] disabled:opacity-60 ${focusRing}`}
        >
          {busy ? 'One moment…' : signUp ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
