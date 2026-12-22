'use client'

import { useEffect, useState } from 'react'
import { Check, LogOut, Minus, Plus, Share2, UserMinus, Users } from 'lucide-react'
import type { SharedGoal } from '@/app/api/shared-goals/route'
import { Amount } from '@/components/money'
import { focusRing, MoveForm, NewGoalForm, smallButton, TONES } from '@/components/plans-screens'
import { formatINR } from '@/lib/money'

// Goals saved for together (api/shared-goals). Each person keeps count of what they put in; the money itself stays in
// their own accounts, which nobody else sees. An invite is a link with the token after the #, so it never reaches a
// server log.

type Invite = { name: string; target: number; people: number; joined: boolean }
const JOIN = /^#join=([\w-]{10,60})$/

async function call(body?: object) {
  const res = await fetch('/api/shared-goals', {
    cache: 'no-store',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  }).catch(() => null)
  const reply = await res?.json().catch(() => null)
  if (!res?.ok || !reply) throw new Error(reply?.error ?? 'Could not reach Orby. Check your connection and try again.')
  return reply as { goals: SharedGoal[]; invite?: Invite }
}

export function SharedGoals() {
  const [goals, setGoals] = useState<SharedGoal[] | null>(null)
  const [invite, setInvite] = useState<(Invite & { token: string }) | null>(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    const token = JOIN.exec(location.hash)?.[1]
    const load = async () => {
      try {
        const { goals } = await call()
        if (live) setGoals(goals)
        if (!token) return
        const { invite } = await call({ action: 'peek', token })
        if (live && invite && !invite.joined) setInvite({ ...invite, token })
      } catch (e) {
        if (live) setError((e as Error).message)
      }
      history.replaceState(history.state, '', location.pathname + location.search)
    }
    void load()
    return () => {
      live = false
    }
  }, [])

  // True once saved; a refusal is shown above the goals.
  const act = async (body: object) => {
    setError('')
    try {
      setGoals((await call(body)).goals)
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    }
  }

  return (
    <section aria-labelledby="shared-goals-heading" className="mt-4 flex min-w-0 flex-col gap-4">
      <div>
        <h2 id="shared-goals-heading" className="text-xl font-semibold text-text">
          Saving together
        </h2>
        <p className="mt-1 text-sm text-muted">
          A trip, a gift, the flat deposit. Members see each other&rsquo;s first name and what each has put in, nothing else.
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {invite && (
        <div className="flex flex-col gap-4 rounded-card bg-hero p-5 text-on-hero sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-lg font-semibold break-words">Join “{invite.name}”?</p>
            <p className="mt-0.5 text-sm opacity-80">
              {invite.people} {invite.people === 1 ? 'person is' : 'people are'} saving <Amount paise={invite.target} /> together. They will
              see your first name and what you put in.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={() => setInvite(null)} className={`${smallButton} h-11 bg-white/10 px-5`}>
              Not now
            </button>
            <button
              type="button"
              onClick={async () => (await act({ action: 'join', token: invite.token })) && setInvite(null)}
              className={`${smallButton} h-11 bg-on-hero px-5 text-hero`}
            >
              Join
            </button>
          </div>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        {goals?.map((g, i) => (
          <SharedCard key={g.id} goal={g} tone={TONES[(i + 1) % TONES.length]} act={act} />
        ))}
        {adding ? (
          <NewGoalForm
            id="shared-goal"
            title="New shared goal"
            onCreate={async input => (await act({ action: 'create', ...input })) && setAdding(false)}
            onDone={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={`flex min-h-32 items-center justify-center gap-2 rounded-card border-2 border-dashed border-border p-5 text-sm font-semibold text-text transition-colors hover:bg-surface ${focusRing}`}
          >
            <Users aria-hidden="true" className="size-5" />
            Start a shared goal
          </button>
        )}
      </div>
    </section>
  )
}

function SharedCard({ goal: g, tone, act }: { goal: SharedGoal; tone: string; act: (body: object) => Promise<boolean> }) {
  const [mode, setMode] = useState<'add' | 'take' | null>(null)
  const [copied, setCopied] = useState(false)
  const saved = g.members.reduce((s, m) => s + m.saved, 0)
  const mine = g.members.find(m => m.me)?.saved ?? 0
  const ratio = saved / g.target

  async function share() {
    const url = `${location.origin}/finance/goals#join=${g.token}`
    if (navigator.share) return void navigator.share({ title: g.name, text: `Save for “${g.name}” with me on Orby`, url }).catch(() => {})
    await navigator.clipboard.writeText(url).catch(() => window.prompt('Copy this link', url))
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  const leave = () => {
    const last = g.members.length === 1
    if (window.confirm(last ? `Delete “${g.name}”? You’re the only one in it.` : `Leave “${g.name}”? What you put in stops counting.`))
      void act({ action: 'leave', id: g.id })
  }

  return (
    <article className={`flex min-w-0 flex-col gap-4 rounded-card p-5 text-on-pastel ${tone}`}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 translate="no" className="truncate text-lg font-semibold">
            {g.name}
          </h3>
          <p className="text-xs font-medium">
            {g.due
              ? `By ${new Date(g.due).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`
              : 'No date'}
          </p>
        </div>
        <button
          type="button"
          onClick={leave}
          aria-label={`${g.members.length === 1 ? 'Delete' : 'Leave'} ${g.name}`}
          className={`${smallButton} bg-black/10 hover:bg-black/15`}
        >
          <LogOut aria-hidden="true" className="size-3.5" />
        </button>
      </div>
      <div>
        <p className="text-[clamp(1.5rem,7vw,2rem)] leading-none font-bold tracking-tight">
          <Amount paise={saved} />
        </p>
        <p className="mt-1 text-sm font-medium">
          of <Amount paise={g.target} /> · {Math.min(100, Math.floor(ratio * 100))}%
        </p>
      </div>
      <div className="h-2.5 overflow-hidden rounded-pill bg-black/10">
        <div
          className="h-full rounded-pill bg-on-pastel transition-[translate] duration-500 ease-out"
          style={{ translate: `${(Math.min(ratio, 1) - 1) * 100}% 0` }}
        />
      </div>
      <ul aria-label="Members" className="flex flex-col gap-1.5 text-sm font-medium">
        {g.members.map(m => (
          <li key={m.id} className="flex min-h-7 min-w-0 items-center justify-between gap-3">
            <span className="truncate">{m.me ? 'You' : m.name}</span>
            <span className="flex shrink-0 items-center gap-2">
              <Amount paise={m.saved} className="font-semibold" />
              {g.members[0].me && !m.me && (
                <button
                  type="button"
                  aria-label={`Remove ${m.name}`}
                  onClick={() =>
                    window.confirm(`Remove ${m.name} from “${g.name}”? Old invite links stop working.`) &&
                    void act({ action: 'remove', id: g.id, member: m.id })
                  }
                  className={`grid size-7 place-items-center rounded-full bg-black/10 hover:bg-black/15 ${focusRing}`}
                >
                  <UserMinus aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {saved >= g.target && <p className="text-sm font-semibold">Goal reached, together.</p>}
      {mode ? (
        <MoveForm
          id={g.id}
          limit={mine}
          mode={mode}
          onSave={async amount => (await act({ action: 'move', id: g.id, amount: mode === 'add' ? amount : -amount })) && setMode(null)}
          onCancel={() => setMode(null)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('add')}
            className={`${smallButton} flex-1 justify-center whitespace-nowrap bg-on-pastel text-pastel-4`}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add money
          </button>
          {mine > 0 && (
            <button
              type="button"
              onClick={() => setMode('take')}
              aria-label={`Take out, up to ${formatINR(mine)}`}
              className={`${smallButton} flex-1 justify-center whitespace-nowrap bg-black/10 hover:bg-black/15`}
            >
              <Minus aria-hidden="true" className="size-4" />
              Take out
            </button>
          )}
          <button type="button" onClick={share} className={`${smallButton} flex-1 justify-center bg-black/10 hover:bg-black/15`}>
            {copied ? <Check aria-hidden="true" className="size-4" /> : <Share2 aria-hidden="true" className="size-4" />}
            {copied ? 'Copied' : 'Invite'}
          </button>
        </div>
      )}
    </article>
  )
}
