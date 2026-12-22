'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { EmailField, focusRing, PasswordField } from '@/components/sign-in-form'
import { authClient } from '@/lib/auth-client'

const button = `min-h-12 rounded-pill bg-text text-base font-semibold text-bg transition-transform active:scale-[0.98] disabled:opacity-60 ${focusRing}`

// Both halves of a forgotten password: asking for the emailed link, and, opened from that link, choosing a new password.
export function ResetPassword() {
  // The link's code sits after the #, which browsers never send to a server, and leaves the address bar once read.
  // undefined: not read yet. null: no code, so ask for an email.
  const [token, setToken] = useState<string | null>()
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const read = () => {
      const code = window.location.hash.slice(1)
      setToken(t => code || t || null)
      if (!code) return
      setError(null)
      window.history.replaceState(null, '', window.location.pathname)
    }
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const newPassword = String(form.get('password') ?? '')
    if (token ? newPassword.length < 8 : !email) return setError(token ? 'Use a password of at least 8 characters.' : 'Enter your email.')
    setBusy(true)
    setError(null)
    const fetchOptions = { signal: AbortSignal.timeout(20_000) }
    let error: { status: number; code?: string; message?: string } | null
    try {
      ;({ error } = token
        ? await authClient.resetPassword({ newPassword, token, fetchOptions })
        : await authClient.requestPasswordReset({ email, fetchOptions }))
    } catch {
      error = { status: 0, message: 'Could not reach Orby. Check your connection and try again.' }
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load, so nothing of the old sign-in stays
    if (!error && token) return window.location.assign('/sign-in?reset=1')
    setBusy(false)
    if (!error) return setSentTo(email)
    if (error.code === 'INVALID_TOKEN') setToken(null)
    setError(
      error.code === 'INVALID_TOKEN'
        ? 'That link has expired or was already used. Enter your email for a new one.'
        : error.status === 429
          ? 'Too many tries. Wait a few minutes, then try again.'
          : (error.message ?? 'That did not work. Try again.'),
    )
  }

  if (token === undefined) return <div className="min-h-72" aria-busy="true" />
  return (
    <div className="flex w-full max-w-sm flex-col gap-6">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-bold tracking-tight text-text">
          {token ? 'Choose a new password' : sentTo ? 'Check your email' : 'Forgot your password?'}
        </h1>
        <p role={sentTo && !token ? 'status' : undefined} className="text-pretty text-muted">
          {token ? (
            'You’ll be signed out everywhere, then sign in with the new one.'
          ) : sentTo ? (
            <>
              If <strong className="font-semibold break-words text-text">{sentTo}</strong> has an Orby account, a link is on its way. It
              works for one hour. Look in spam too.
            </>
          ) : (
            'Enter your email and we’ll send you a link to choose a new one.'
          )}
        </p>
      </div>
      {(token || !sentTo) && (
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          {token ? <PasswordField key="new" isNew /> : <EmailField key="email" />}
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className={`mt-2 ${button}`}>
            {busy ? 'One moment…' : token ? 'Save new password' : 'Email me a link'}
          </button>
        </form>
      )}
      <Link
        href="/sign-in"
        className={`mx-auto flex min-h-11 items-center rounded-pill px-4 text-sm font-semibold text-muted hover:text-text ${focusRing}`}
      >
        Back to sign in
      </Link>
    </div>
  )
}
