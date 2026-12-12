'use client'

import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { periodKey } from './money'
import { sampleState, type OrbyState } from './sample-data'
import type { Category } from './types'

export { sampleState }
export type { OrbyState }

const KEY = 'orby:v1'
const LIST_KEYS = ['accounts', 'txns', 'commitments', 'debts', 'holdings', 'fds', 'planner'] as const
const OBJECT_KEYS = ['profile', 'savings', 'usdInr', 'schedule', 'modules', 'lastAccountByCategory'] as const

function isOrbyState(x: unknown): x is OrbyState {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Record<string, unknown>
  return (
    s.version === 1 &&
    typeof s.payday === 'number' &&
    typeof s.salary === 'number' &&
    LIST_KEYS.every(k => Array.isArray(s[k])) &&
    OBJECT_KEYS.every(k => typeof s[k] === 'object' && s[k] !== null)
  )
}

// Pure: anything unreadable or from another version falls back to sample data.
export function loadState(raw: string | null): OrbyState {
  if (raw === null) return sampleState()
  try {
    const parsed: unknown = JSON.parse(raw)
    return isOrbyState(parsed) ? parsed : sampleState()
  } catch {
    return sampleState()
  }
}

export type OrbyAction =
  | { type: 'hydrate'; state: OrbyState }
  | { type: 'addExpense'; id: string; date: string; amount: number; category: Category; accountId: string; note?: string; litres?: number }
  | { type: 'addIncome'; id: string; date: string; amount: number; category: 'salary' | 'extra-income'; accountId: string }
  | { type: 'confirmPaid'; id: string; today: string; commitmentId: string; accountId: string }
  | { type: 'setPhoto'; dataUrl?: string }
  | { type: 'setModule'; key: 'debts' | 'investments'; on: boolean }

export function orbyReducer(state: OrbyState, action: OrbyAction): OrbyState {
  switch (action.type) {
    case 'hydrate':
      return action.state
    case 'addExpense':
      return {
        ...state,
        txns: [
          ...state.txns,
          {
            id: action.id,
            date: action.date,
            amount: action.amount,
            type: 'expense',
            accountId: action.accountId,
            category: action.category,
            note: action.note,
            litres: action.litres,
          },
        ],
        lastAccountByCategory: { ...state.lastAccountByCategory, [action.category]: action.accountId },
      }
    case 'addIncome':
      return {
        ...state,
        txns: [
          ...state.txns,
          { id: action.id, date: action.date, amount: action.amount, type: 'income', accountId: action.accountId, category: action.category },
        ],
      }
    case 'confirmPaid': {
      const c = state.commitments.find(x => x.id === action.commitmentId)
      const key = periodKey(new Date(`${action.today}T00:00:00Z`), state.payday)
      if (!c || c.paid[key] !== undefined) return state
      return {
        ...state,
        commitments: state.commitments.map(x =>
          x.id === c.id ? { ...x, paid: { ...x.paid, [key]: action.accountId } } : x,
        ),
        txns: [
          ...state.txns,
          {
            id: action.id,
            date: action.today,
            amount: c.amount,
            type: 'expense',
            accountId: action.accountId,
            category: c.group,
            note: c.name,
          },
        ],
      }
    }
    case 'setPhoto':
      return { ...state, profile: { ...state.profile, photo: action.dataUrl } }
    case 'setModule':
      return { ...state, modules: { ...state.modules, [action.key]: action.on } }
  }
}

const todayISO = () => new Date().toISOString().slice(0, 10)

// randomUUID needs a secure context, so plain-http LAN testing falls back to a non-crypto id.
export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

export interface OrbyApi {
  state: OrbyState
  ready: boolean
  addExpense(i: { amount: number; category: Category; accountId: string; note?: string; litres?: number; date?: string }): void
  addIncome(i: { amount: number; category: 'salary' | 'extra-income'; accountId: string }): void
  confirmPaid(commitmentId: string, accountId: string): void
  setPhoto(dataUrl?: string): void
  setModule(k: 'debts' | 'investments', on: boolean): void
}

const OrbyContext = createContext<OrbyApi | null>(null)

// Reading or writing storage can throw (privacy modes, quota); the app keeps working in memory.
function readStored(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function OrbyProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(orbyReducer, undefined, () => sampleState())
  // One-shot flag: false until the stored state has been read on the client.
  const [ready, markReady] = useReducer(() => true, false)

  useEffect(() => {
    dispatch({ type: 'hydrate', state: loadState(readStored()) })
    markReady()
  }, [])

  useEffect(() => {
    if (!ready) return
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      // Quota or privacy mode: keep the in-memory state.
    }
  }, [state, ready])

  const api = useMemo<OrbyApi>(
    () => ({
      state,
      ready,
      addExpense: i =>
        dispatch({
          type: 'addExpense',
          id: newId(),
          date: i.date ?? todayISO(),
          amount: i.amount,
          category: i.category,
          accountId: i.accountId,
          note: i.note,
          litres: i.litres,
        }),
      addIncome: i =>
        dispatch({
          type: 'addIncome',
          id: newId(),
          date: todayISO(),
          amount: i.amount,
          category: i.category,
          accountId: i.accountId,
        }),
      confirmPaid: (commitmentId, accountId) =>
        dispatch({ type: 'confirmPaid', id: newId(), today: todayISO(), commitmentId, accountId }),
      setPhoto: dataUrl => dispatch({ type: 'setPhoto', dataUrl }),
      setModule: (key, on) => dispatch({ type: 'setModule', key, on }),
    }),
    [state, ready],
  )

  return <OrbyContext.Provider value={api}>{children}</OrbyContext.Provider>
}

export function useOrby(): OrbyApi {
  const v = useContext(OrbyContext)
  if (!v) throw new Error('useOrby must be used inside OrbyProvider')
  return v
}
