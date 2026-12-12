'use client'

import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { localToday, periodKey } from './money'
import { sampleState, type OrbyState } from './sample-data'
import type { Category } from './types'

export { sampleState }
export type { OrbyState }

const KEY = 'orby:v1'

// Shape checks on the fields screens read; a stored blob failing any of them is discarded.
type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null
const isNum = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x)
const isStr = (x: unknown): boolean => typeof x === 'string'
const isDate = (x: unknown): boolean => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
const all = (v: unknown, f: (x: unknown) => boolean): boolean => Array.isArray(v) && v.every(f)

const isAccount = (a: unknown) => isObj(a) && isStr(a.id) && isStr(a.nickname) && isNum(a.openingBalance)
const isTxn = (t: unknown) =>
  isObj(t) &&
  isStr(t.id) &&
  isDate(t.date) &&
  isNum(t.amount) &&
  (t.type === 'expense' || t.type === 'income' || t.type === 'transfer') &&
  isStr(t.accountId) &&
  isStr(t.category)
const isCommitment = (c: unknown) =>
  isObj(c) && isStr(c.id) && isStr(c.name) && isStr(c.group) && isNum(c.amount) && isNum(c.dueDay) && isStr(c.accountId) && isObj(c.paid)
const isDebt = (d: unknown) => isObj(d) && isStr(d.id) && isStr(d.name) && isNum(d.owed) && isNum(d.monthlyDue) && isNum(d.dueDay)
const isHolding = (h: unknown) =>
  isObj(h) && isStr(h.id) && isStr(h.symbol) && isNum(h.quantity) && isNum(h.price) && isDate(h.priceDate) && all(h.history, isNum)
const isFd = (f: unknown) =>
  isObj(f) && isStr(f.id) && isNum(f.principal) && isNum(f.ratePct) && isDate(f.startDate) && isDate(f.maturityDate)
const isPlanner = (p: unknown) => isObj(p) && isStr(p.id) && isDate(p.date) && isStr(p.title)
const isSchedule = (s: unknown) => isObj(s) && (s.kind === 'weekly' || s.kind === 'rotation') && isStr(s.start) && isStr(s.end)

function isOrbyState(x: unknown): x is OrbyState {
  if (!isObj(x) || x.version !== 1) return false
  return (
    isNum(x.payday) &&
    isNum(x.salary) &&
    isObj(x.profile) &&
    isObj(x.savings) &&
    isObj(x.usdInr) &&
    isNum(x.usdInr.rate) &&
    isDate(x.usdInr.date) &&
    isSchedule(x.schedule) &&
    isObj(x.modules) &&
    isObj(x.lastAccountByCategory) &&
    all(x.accounts, isAccount) &&
    all(x.txns, isTxn) &&
    all(x.commitments, isCommitment) &&
    all(x.debts, isDebt) &&
    all(x.holdings, isHolding) &&
    all(x.fds, isFd) &&
    all(x.planner, isPlanner)
  )
}

// Money entered by the user must be a whole, positive number of paise/cents.
const validMoney = (n: number) => Number.isSafeInteger(n) && n > 0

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
  | { type: 'addTransfer'; id: string; date: string; amount: number; fromId: string; toId: string; note?: string }
  | { type: 'confirmPaid'; id: string; today: string; commitmentId: string; accountId: string }
  | { type: 'setPhoto'; dataUrl?: string }
  | { type: 'setModule'; key: 'debts' | 'investments'; on: boolean }

export function orbyReducer(state: OrbyState, action: OrbyAction): OrbyState {
  switch (action.type) {
    case 'hydrate':
      return action.state
    case 'addExpense':
      if (!validMoney(action.amount)) return state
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
      if (!validMoney(action.amount)) return state
      return {
        ...state,
        txns: [
          ...state.txns,
          { id: action.id, date: action.date, amount: action.amount, type: 'income', accountId: action.accountId, category: action.category },
        ],
      }
    case 'addTransfer': {
      // Between two of the user's own accounts only; a transfer never counts as income or spending.
      const known = (id: string) => state.accounts.some(a => a.id === id)
      if (!validMoney(action.amount) || action.fromId === action.toId || !known(action.fromId) || !known(action.toId)) return state
      return {
        ...state,
        txns: [
          ...state.txns,
          {
            id: action.id,
            date: action.date,
            amount: action.amount,
            type: 'transfer',
            accountId: action.fromId,
            toAccountId: action.toId,
            category: 'other',
            note: action.note,
          },
        ],
      }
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

// Null until the stored state is read on the client, so nothing clock- or storage-dependent renders on the server.
export function orbyStoreReducer(state: OrbyState | null, action: OrbyAction): OrbyState | null {
  if (state === null) return action.type === 'hydrate' ? action.state : null
  return orbyReducer(state, action)
}

const todayISO = () => localToday().toISOString().slice(0, 10)

// randomUUID needs a secure context, so plain-http LAN testing falls back to a non-crypto id.
export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

export interface OrbyApi {
  state: OrbyState
  ready: true
  addExpense(i: { amount: number; category: Category; accountId: string; note?: string; litres?: number; date?: string }): void
  addIncome(i: { amount: number; category: 'salary' | 'extra-income'; accountId: string; date?: string }): void
  addTransfer(i: { amount: number; fromId: string; toId: string; note?: string; date?: string }): void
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
  const [state, dispatch] = useReducer(orbyStoreReducer, null)

  // Read storage only after mount, so server and client render the same markup.
  useEffect(() => {
    dispatch({ type: 'hydrate', state: loadState(readStored()) })
  }, [])

  useEffect(() => {
    if (state === null) return
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      // Quota or privacy mode: keep the in-memory state.
    }
  }, [state])

  const api = useMemo<OrbyApi | null>(
    () =>
      state === null
        ? null
        : {
            state,
            ready: true,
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
                date: i.date ?? todayISO(),
                amount: i.amount,
                category: i.category,
                accountId: i.accountId,
              }),
            addTransfer: i =>
              dispatch({
                type: 'addTransfer',
                id: newId(),
                date: i.date ?? todayISO(),
                amount: i.amount,
                fromId: i.fromId,
                toId: i.toId,
                note: i.note,
              }),
            confirmPaid: (commitmentId, accountId) =>
              dispatch({ type: 'confirmPaid', id: newId(), today: todayISO(), commitmentId, accountId }),
            setPhoto: dataUrl => dispatch({ type: 'setPhoto', dataUrl }),
            setModule: (key, on) => dispatch({ type: 'setModule', key, on }),
          },
    [state],
  )

  // Always render children so the static shell reaches the server HTML; the context is null until loaded.
  return <OrbyContext value={api}>{children}</OrbyContext>
}

// Wrap only the data-dependent content. Renders a plain placeholder until the stored state is loaded.
export function OrbyGate({ children }: { children: ReactNode }) {
  const v = useContext(OrbyContext)
  if (v === null) return <div className="min-h-[60dvh]" aria-busy="true" />
  return children
}

export function useOrby(): OrbyApi {
  const v = useContext(OrbyContext)
  if (!v) throw new Error('useOrby must be used inside a loaded OrbyGate')
  return v
}
