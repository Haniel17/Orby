'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, Minus, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Card } from '@/components/finance-screen'
import { PageTitle } from '@/components/finance-pages'
import { Amount } from '@/components/money'
import { CATEGORY_LABEL } from '@/lib/categories'
import {
  BUDGET_CATEGORIES,
  budgetLines,
  checkGoalInput,
  GOAL_NAME_MAX,
  monthlyToReach,
  spentThisMonth,
  type BudgetLine,
  type GoalInput,
} from '@/lib/goals'
import { formatINR, localToday, parseRupees } from '@/lib/money'
import { useOrby } from '@/lib/store'
import type { Category, Goal } from '@/lib/types'

export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
const fieldClass = `w-full min-w-0 rounded-2xl bg-surface-2 px-4 py-3 text-base text-text placeholder:text-muted ${focusRing}`
export const smallButton = `inline-flex h-9 shrink-0 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold transition-colors ${focusRing}`
const todayISO = () => localToday().toISOString().slice(0, 10)
const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const TONES = ['bg-pastel-2', 'bg-pastel-1', 'bg-pastel-3', 'bg-pastel-4']

// Over the limit is danger, from 80% a warning, otherwise the plain accent.
const barTone = (ratio: number) => (ratio > 1 ? 'bg-danger' : ratio >= 0.8 ? 'bg-warning' : 'bg-accent')

function Bar({ ratio, tone, label }: { ratio: number; tone: string; label: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(Math.min(ratio, 1) * 100)}
      className="h-2.5 overflow-hidden rounded-pill bg-surface-2"
    >
      <div
        className={`tile-grow-x h-full rounded-pill transition-[translate] duration-500 ease-out ${tone}`}
        style={{ translate: `${(Math.min(ratio, 1) - 1) * 100}% 0` }}
      />
    </div>
  )
}

function BudgetRow({ line }: { line: BudgetLine }) {
  const label = CATEGORY_LABEL[line.category]
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
        <span className="truncate font-semibold text-text">{label}</span>
        <span className={`shrink-0 ${line.left < 0 ? 'font-semibold text-danger' : 'text-muted'}`}>
          {line.left < 0 ? (
            <>
              <Amount paise={-line.left} /> over
            </>
          ) : (
            <>
              <Amount paise={line.left} /> left
            </>
          )}
        </span>
      </div>
      <Bar ratio={line.ratio} tone={barTone(line.ratio)} label={`${label}: ${Math.round(line.ratio * 100)}% of the limit used`} />
      <p className="text-xs text-muted">
        <Amount paise={line.spent} /> of <Amount paise={line.limit} />
      </p>
    </div>
  )
}

// Overview card: the three categories closest to their limit.
export function BudgetsCard() {
  const { state } = useOrby()
  const lines = budgetLines(state.budgets, state.txns, todayISO()).slice(0, 3)
  return (
    <Card id="budgets" title="Budgets this month">
      {lines.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Set a monthly limit for food, going out or shopping and see how much is left.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-4">
          {lines.map(l => (
            <BudgetRow key={l.category} line={l} />
          ))}
        </div>
      )}
      <Link
        href="/finance/budgets"
        className={`mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-text underline-offset-4 hover:underline ${focusRing}`}
      >
        {lines.length === 0 ? 'Set budgets' : 'All budgets'}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </Card>
  )
}

export function BudgetsScreen() {
  const { state, setBudget } = useOrby()
  const [editing, setEditing] = useState<Category | null>(null)
  const today = todayISO()
  const spent = spentThisMonth(state.txns, today)
  const lines = budgetLines(state.budgets, state.txns, today)
  const total = lines.reduce((s, l) => s + l.limit, 0)
  const used = lines.reduce((s, l) => s + l.spent, 0)

  return (
    <>
      <PageTitle
        title="Budgets"
        sub="A monthly limit for each kind of spending. It starts again on the 1st."
        figure={
          lines.length > 0 ? (
            <p className="text-sm text-muted">
              <Amount paise={used} className="font-semibold text-text" /> of <Amount paise={total} />
            </p>
          ) : undefined
        }
      />
      <section aria-label="Budgets by category" className="rounded-card bg-surface p-2 md:p-3">
        <ul className="flex flex-col divide-y divide-border">
          {BUDGET_CATEGORIES.map(c => {
            const limit = state.budgets[c]
            const line = lines.find(l => l.category === c)
            return (
              <li key={c} className="px-3 py-4">
                {editing === c ? (
                  <LimitForm
                    category={c}
                    limit={limit}
                    onSave={paise => {
                      setBudget(c, paise)
                      setEditing(null)
                    }}
                    onCancel={() => setEditing(null)}
                  />
                ) : (
                  <div className="flex min-w-0 items-center gap-4">
                    <div className="min-w-0 flex-1">
                      {line ? (
                        <BudgetRow line={line} />
                      ) : (
                        <>
                          <p className="text-sm font-semibold text-text">{CATEGORY_LABEL[c]}</p>
                          <p className="text-xs text-muted">
                            No limit · <Amount paise={spent[c] ?? 0} /> spent this month
                          </p>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(c)}
                      aria-label={limit ? `Change the ${CATEGORY_LABEL[c]} limit` : `Set a ${CATEGORY_LABEL[c]} limit`}
                      className={`${smallButton} bg-surface-2 text-text hover:bg-bg`}
                    >
                      {limit ? <Pencil aria-hidden="true" className="size-3.5" /> : <Plus aria-hidden="true" className="size-4" />}
                      {limit ? 'Edit' : 'Set'}
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}

function LimitForm({
  category,
  limit,
  onSave,
  onCancel,
}: {
  category: Category
  limit?: number
  onSave: (paise: number) => void
  onCancel: () => void
}) {
  const [text, setText] = useState(limit ? String(limit / 100) : '')
  const [error, setError] = useState('')
  const id = `limit-${category}`
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = parseRupees(text)
    if (!p.ok) return setError(p.error)
    onSave(p.paise)
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-text">
        {CATEGORY_LABEL[category]} limit each month
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          autoFocus
          value={text}
          onChange={e => setText(e.target.value)}
          inputMode="decimal"
          placeholder="₹5,000"
          aria-invalid={error !== ''}
          aria-describedby={error ? `${id}-error` : undefined}
          className={fieldClass}
        />
        <button type="submit" className={`${smallButton} h-auto bg-accent px-5 text-on-accent`}>
          Save
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className={`${smallButton} bg-surface-2 text-text`}>
          Cancel
        </button>
        {limit !== undefined && (
          <button type="button" onClick={() => onSave(0)} className={`${smallButton} text-danger hover:bg-surface-2`}>
            Remove limit
          </button>
        )}
      </div>
    </form>
  )
}

// Overview card: every goal as a slim bar.
export function GoalsCard() {
  const { state } = useOrby()
  return (
    <Card id="goals" title="Savings goals">
      {state.goals.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Saving for a trip, a bike or a safety net? Give it a goal and watch it fill up.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {state.goals.slice(0, 3).map((g, i) => (
            <li key={g.id} className="flex min-w-0 flex-col gap-2">
              <div className="flex min-w-0 items-baseline justify-between gap-3 text-sm">
                <span translate="no" className="truncate font-semibold text-text">
                  {g.name}
                </span>
                <span className="shrink-0 text-muted">{Math.min(100, Math.floor((g.saved / g.target) * 100))}%</span>
              </div>
              <Bar ratio={g.saved / g.target} tone={TONES[i % TONES.length]} label={`${g.name}: saved so far`} />
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/finance/goals"
        className={`mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-text underline-offset-4 hover:underline ${focusRing}`}
      >
        {state.goals.length === 0 ? 'Start a goal' : 'All goals'}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </Card>
  )
}

export function GoalsScreen() {
  const { state, addGoal } = useOrby()
  const [adding, setAdding] = useState(false)
  const saved = state.goals.reduce((s, g) => s + g.saved, 0)
  return (
    <>
      <PageTitle
        title="Savings goals"
        sub="Money you are putting aside for something. Orby keeps count; your bank balances do not change."
        figure={
          state.goals.length > 0 ? (
            <p className="text-sm text-muted">
              <Amount paise={saved} className="font-semibold text-text" /> saved
            </p>
          ) : undefined
        }
      />
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        {state.goals.map((g, i) => (
          <GoalCard key={g.id} goal={g} tone={TONES[i % TONES.length]} />
        ))}
        {adding ? (
          <NewGoalForm
            onCreate={input => {
              addGoal(input)
              setAdding(false)
            }}
            onDone={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className={`flex min-h-32 items-center justify-center gap-2 rounded-card border-2 border-dashed border-border p-5 text-sm font-semibold text-text transition-colors hover:bg-surface ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-5" />
            New goal
          </button>
        )}
      </div>
    </>
  )
}

function GoalCard({ goal: g, tone }: { goal: Goal; tone: string }) {
  const { moveGoalMoney, removeGoal } = useOrby()
  const [mode, setMode] = useState<'add' | 'take' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const ratio = g.saved / g.target
  const done = g.saved >= g.target
  const monthly = monthlyToReach(g, todayISO())
  return (
    <section aria-labelledby={`goal-${g.id}`} className={`flex min-w-0 flex-col gap-4 rounded-card p-5 text-on-pastel ${tone}`}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div translate="no" className="min-w-0">
          <h2 id={`goal-${g.id}`} className="truncate text-lg font-semibold">
            {g.name}
          </h2>
          <p className="text-xs font-medium opacity-75">{g.due ? `By ${dateFmt.format(new Date(g.due))}` : 'No date'}</p>
        </div>
        <button
          type="button"
          onClick={() => (confirming ? removeGoal(g.id) : setConfirming(true))}
          onBlur={() => setConfirming(false)}
          className={`${smallButton} bg-black/10 hover:bg-black/15`}
          aria-label={confirming ? `Tap again to delete ${g.name}` : `Delete ${g.name}`}
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
          {confirming && 'Delete?'}
        </button>
      </div>
      <div>
        <p className="text-[clamp(1.5rem,7vw,2rem)] leading-none font-bold tracking-tight">
          <Amount paise={g.saved} />
        </p>
        <p className="mt-1 text-sm font-medium opacity-75">
          of <Amount paise={g.target} /> · {Math.min(100, Math.floor(ratio * 100))}%
        </p>
      </div>
      <div className="h-2.5 overflow-hidden rounded-pill bg-black/10">
        <div
          className="h-full rounded-pill bg-on-pastel transition-[translate] duration-500 ease-out"
          style={{ translate: `${(Math.min(ratio, 1) - 1) * 100}% 0` }}
        />
      </div>
      <p className="text-sm font-medium">
        {done ? (
          'Goal reached. Nicely done.'
        ) : monthly !== null ? (
          <>
            Put aside <Amount paise={monthly} className="font-bold" /> a month to get there on time.
          </>
        ) : (
          <>
            <Amount paise={g.target - g.saved} className="font-bold" /> to go.
          </>
        )}
      </p>
      {mode ? (
        <MoveForm
          id={g.id}
          limit={g.saved}
          mode={mode}
          onSave={amount => {
            moveGoalMoney(g.id, mode === 'add' ? amount : -amount)
            setMode(null)
          }}
          onCancel={() => setMode(null)}
        />
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('add')}
            className={`${smallButton} flex-1 justify-center bg-on-pastel text-pastel-4`}
          >
            <Plus aria-hidden="true" className="size-4" />
            Add money
          </button>
          {g.saved > 0 && (
            <button
              type="button"
              onClick={() => setMode('take')}
              className={`${smallButton} flex-1 justify-center bg-black/10 hover:bg-black/15`}
            >
              <Minus aria-hidden="true" className="size-4" />
              Take out
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export function MoveForm({
  id: goalId,
  limit,
  mode,
  onSave,
  onCancel,
}: {
  id: string
  limit: number // the most that can be taken out, in paise
  mode: 'add' | 'take'
  onSave: (paise: number) => unknown
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const id = `move-${goalId}`
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = parseRupees(text)
    if (!p.ok) return setError(p.error)
    if (mode === 'take' && p.paise > limit) return setError(`You have ${formatINR(limit)} in this goal.`)
    void onSave(p.paise)
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {mode === 'add' ? 'How much to add?' : 'How much to take out?'}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          autoFocus
          value={text}
          onChange={e => setText(e.target.value)}
          inputMode="decimal"
          placeholder="₹1,000"
          aria-invalid={error !== ''}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full min-w-0 rounded-2xl bg-surface px-4 py-2.5 text-base text-text placeholder:text-muted ${focusRing}`}
        />
        <button type="submit" className={`${smallButton} h-auto bg-on-pastel px-4 text-pastel-4`}>
          Save
        </button>
        <button type="button" onClick={onCancel} aria-label="Cancel" className={`${smallButton} h-auto bg-black/10 px-3`}>
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm font-medium text-on-pastel">
          {error}
        </p>
      )}
    </form>
  )
}

export function NewGoalForm({
  id = 'goal',
  title = 'New goal',
  onCreate,
  onDone,
}: {
  id?: string
  title?: string
  onCreate: (input: GoalInput) => unknown // closes the form itself once saved
  onDone: () => void
}) {
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [due, setDue] = useState('')
  const [error, setError] = useState<{ field: string; message: string } | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const t = parseRupees(target)
    if (!t.ok) return setError({ field: 'target', message: t.error })
    const input = { name, target: t.paise, due: due || undefined }
    const problem = checkGoalInput(input, todayISO())
    if (problem) return setError(problem)
    void onCreate(input)
  }
  const err = (f: string) =>
    error?.field === f ? (
      <p id={`${id}-${f}-error`} role="alert" className="text-sm text-danger">
        {error.message}
      </p>
    ) : null
  return (
    <form onSubmit={submit} noValidate aria-labelledby={`${id}-title`} className="flex flex-col gap-4 rounded-card bg-surface p-5">
      <h2 id={`${id}-title`} className="text-lg font-semibold text-text">
        {title}
      </h2>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-name`} className="text-sm font-medium text-text">
          What for?
        </label>
        <input
          id={`${id}-name`}
          autoFocus
          value={name}
          maxLength={GOAL_NAME_MAX}
          onChange={e => setName(e.target.value)}
          placeholder="Trip to Goa"
          aria-invalid={error?.field === 'name'}
          aria-describedby={error?.field === 'name' ? `${id}-name-error` : undefined}
          className={fieldClass}
        />
        {err('name')}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-target`} className="text-sm font-medium text-text">
            Amount
          </label>
          <input
            id={`${id}-target`}
            value={target}
            onChange={e => setTarget(e.target.value)}
            inputMode="decimal"
            placeholder="₹40,000"
            aria-invalid={error?.field === 'target'}
            aria-describedby={error?.field === 'target' ? `${id}-target-error` : undefined}
            className={fieldClass}
          />
          {err('target')}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-due`} className="text-sm font-medium text-text">
            By <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id={`${id}-due`}
            type="date"
            value={due}
            min={todayISO()}
            onChange={e => setDue(e.target.value)}
            aria-invalid={error?.field === 'due'}
            aria-describedby={error?.field === 'due' ? `${id}-due-error` : undefined}
            className={fieldClass}
          />
          {err('due')}
        </div>
      </div>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onDone}
          className={`flex-1 rounded-pill bg-surface-2 px-5 py-3 font-semibold text-text ${focusRing}`}
        >
          Cancel
        </button>
        <button type="submit" className={`flex-1 rounded-pill bg-accent px-5 py-3 font-semibold text-on-accent ${focusRing}`}>
          Create goal
        </button>
      </div>
    </form>
  )
}
