'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { Mark } from '@/components/mark'
import { authClient } from '@/lib/auth-client'
import { CONSENT_POINTS, CONSENT_VERSION } from '@/lib/consent'
import { forgetThisDevice } from '@/lib/saved-state'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
type Ask = { kind: 'consent' } | { kind: 'deleting'; at: Date } | null

const post = (body: object) =>
  fetch('/api/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => {
    if (!r.ok) throw new Error()
  })

// What to ask, if anything; nothing when Orby can't be reached.
async function check(): Promise<Ask> {
  try {
    const r = await fetch('/api/account')
    if (!r.ok) return null
    const a = (await r.json()) as { consent: string | null; deleteAt: string | null }
    if (a.deleteAt) return { kind: 'deleting', at: new Date(a.deleteAt) }
    return a.consent === CONSENT_VERSION ? null : { kind: 'consent' }
  } catch {
    return null
  }
}

async function signOut() {
  await authClient.signOut().catch(() => {})
  forgetThisDevice()
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops the account's data from memory
  window.location.assign('/sign-in')
}

// Asks once for agreement to the current Privacy Policy and Terms (again whenever CONSENT_VERSION changes), and offers
// to keep an account its owner asked to delete. When Orby can't be reached, it asks nothing and tries on the next open.
export function ConsentGate() {
  const [ask, setAsk] = useState<Ask>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    void check().then(setAsk)
  }, [])
  if (!ask) return null

  const act = (body: object) => async () => {
    setBusy(true)
    setError('')
    try {
      await post(body)
      setAsk(await check())
    } catch {
      setError('Could not reach Orby. Check your connection and try again.')
    }
    setBusy(false)
  }
  const agree = act({ action: 'consent', version: CONSENT_VERSION })
  const keep = act({ action: 'keep' }) // then asks for consent too if the latest policy isn't agreed yet

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-title"
      className="fixed inset-0 z-[80] flex animate-[fade-in_300ms_ease-out] items-center justify-center bg-bg/95 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="flex max-h-full w-full max-w-md animate-[page-rise_500ms_cubic-bezier(0.22,1,0.36,1)] flex-col gap-4 rounded-card bg-surface p-6 text-text shadow-xl md:p-8">
        {ask.kind === 'deleting' ? (
          <>
            <div>
              <Mark size={44} />
              <h1 id="consent-title" className="mt-4 text-2xl font-semibold tracking-tight">
                Your account is set to be deleted
              </h1>
              <p className="mt-2 text-muted">
                It will be erased for good on{' '}
                <strong className="text-text">{ask.at.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}</strong>. Keep it,
                and everything stays as it was.
              </p>
            </div>
            <Actions busy={busy} error={error} primary="Keep my account" onPrimary={keep} />
          </>
        ) : (
          <>
            {/* The words scroll and the buttons below stay put, so Agree is in view on the smallest phone. */}
            <div tabIndex={0} className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]">
              <div>
                <Mark size={44} />
                <h1 id="consent-title" className="mt-4 text-2xl font-semibold tracking-tight">
                  Before you carry on
                </h1>
                <p className="mt-2 text-muted">How Orby looks after your data, in short:</p>
              </div>
              <ul className="flex flex-col gap-3">
                {CONSENT_POINTS.map(p => (
                  <li key={p} className="flex gap-3 text-sm">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-pastel-3 text-on-pastel">
                      <Check aria-hidden="true" className="size-3" strokeWidth={3} />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted">
                Read the full{' '}
                <Link href="/privacy" className="font-semibold text-text underline">
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link href="/terms" className="font-semibold text-text underline">
                  Terms of Use
                </Link>
                . By tapping Agree you consent to Orby processing your data for these purposes. You can withdraw any time by deleting your
                account in Settings.
              </p>
            </div>
            <Actions busy={busy} error={error} primary="Agree and continue" onPrimary={agree} />
          </>
        )}
      </div>
    </div>
  )
}

function Actions({ busy, error, primary, onPrimary }: { busy: boolean; error: string; primary: string; onPrimary: () => void }) {
  return (
    <div className="flex shrink-0 flex-col gap-2">
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={onPrimary}
        className={`min-h-12 rounded-pill bg-text text-base font-semibold text-bg transition-transform active:scale-[0.98] disabled:opacity-60 ${focusRing}`}
      >
        {busy ? 'One moment…' : primary}
      </button>
      <button
        type="button"
        onClick={signOut}
        className={`min-h-11 rounded-pill text-sm font-semibold text-muted hover:text-text ${focusRing}`}
      >
        Sign out
      </button>
    </div>
  )
}
