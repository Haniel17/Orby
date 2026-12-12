'use client'

import { createContext, useContext, useEffect, useMemo, useReducer, useSyncExternalStore, type ReactNode } from 'react'
import { checkPlannerInput, type PlannerInput } from './planner'
import { localToday, periodKey } from './money'
import { CATEGORY_LABEL } from './categories'
import { sampleState, type OrbyState } from './sample-data'
import { isIsoDate, isTime, scheduleError } from './schedule'
import type { Category, SchedulePattern } from './types'

export { sampleState }
export type { OrbyState }

const KEY = 'orby:v1'
// Kept once when saved data cannot be read, so a corrupt blob is never the only copy.
export const BACKUP_KEY = 'orby:v1.backup'

// Shape checks on the fields screens read; a stored blob failing any of them is discarded.
type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null
const isNum = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x)
const isStr = (x: unknown): boolean => typeof x === 'string'
const isBool = (x: unknown): boolean => typeof x === 'boolean'
const isDate = (x: unknown): boolean => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
const isDay = (x: unknown): boolean => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 31
const isCategory = (x: unknown): boolean => isStr(x) && Object.hasOwn(CATEGORY_LABEL, x as string)
const isOneOf = (x: unknown, values: string[]): boolean => isStr(x) && values.includes(x as string)
const all = (v: unknown, f: (x: unknown) => boolean): boolean => Array.isArray(v) && v.every(f)
// A period key (YYYY-MM) to the account paid from; absent means nothing was paid.
const isPaidMap = (p: unknown): boolean => p === undefined || (isObj(p) && Object.values(p).every(isStr))
const PHOTO = /^data:image\/(jpeg|png|webp);base64,/
const HOLDING_KINDS = ['in-stock', 'us-stock', 'mutual-fund']
const DEBT_KINDS = ['loan', 'credit-card', 'emi']

const isAccount = (a: unknown) => isObj(a) && isStr(a.id) && isStr(a.nickname) && isNum(a.openingBalance)
const isTxn = (t: unknown) =>
  isObj(t) &&
  isStr(t.id) &&
  isDate(t.date) &&
  isNum(t.amount) &&
  (t.type === 'expense' || t.type === 'income' || t.type === 'transfer') &&
  isStr(t.accountId) &&
  isCategory(t.category)
const isCommitment = (c: unknown) =>
  isObj(c) && isStr(c.id) && isStr(c.name) && isStr(c.group) && isNum(c.amount) && isDay(c.dueDay) && isStr(c.accountId) && isObj(c.paid)
const isDebt = (d: unknown) =>
  isObj(d) &&
  isStr(d.id) &&
  isOneOf(d.kind, DEBT_KINDS) &&
  isStr(d.name) &&
  isNum(d.owed) &&
  isNum(d.monthlyDue) &&
  isNum(d.dueDay) &&
  (d.accountId === undefined || isStr(d.accountId)) &&
  isPaidMap(d.paid)
const isHolding = (h: unknown) =>
  isObj(h) &&
  isStr(h.id) &&
  isOneOf(h.kind, HOLDING_KINDS) &&
  isStr(h.symbol) &&
  isNum(h.quantity) &&
  isNum(h.price) &&
  isDate(h.priceDate) &&
  all(h.history, isNum)
const isFd = (f: unknown) =>
  isObj(f) && isStr(f.id) && isNum(f.principal) && isNum(f.ratePct) && isDate(f.startDate) && isDate(f.maturityDate)
const isOptTime = (x: unknown) => x === undefined || isTime(x)
const isPlanner = (p: unknown) =>
  isObj(p) &&
  isStr(p.id) &&
  isDate(p.date) &&
  isStr(p.title) &&
  ['task', 'event', 'shift', 'due'].includes(p.kind as string) &&
  isOptTime(p.start) &&
  isOptTime(p.end)
// Checked in full because the Planner and Home read every field to expand the schedule.
const isSchedule = (s: unknown) => {
  if (!isObj(s) || !isTime(s.start) || !isTime(s.end)) return false
  if (s.kind === 'weekly') return all(s.days, d => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6)
  if (s.kind === 'rotation') return Number.isInteger(s.on) && Number.isInteger(s.off) && isIsoDate(s.anchor)
  return false
}

function isOrbyState(x: unknown): x is OrbyState {
  if (!isObj(x) || x.version !== 1) return false
  return (
    isDay(x.payday) &&
    isNum(x.salary) &&
    isObj(x.profile) &&
    isStr(x.profile.name) &&
    (x.profile.photo === undefined || (isStr(x.profile.photo) && PHOTO.test(x.profile.photo as string))) &&
    isObj(x.savings) &&
    isOneOf(x.savings.mode, ['amount', 'percent']) &&
    Number.isSafeInteger(x.savings.value) &&
    (x.savings.value as number) >= 0 &&
    isObj(x.usdInr) &&
    isNum(x.usdInr.rate) &&
    isDate(x.usdInr.date) &&
    isSchedule(x.schedule) &&
    isObj(x.modules) &&
    isBool(x.modules.debts) &&
    isBool(x.modules.investments) &&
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

// Pure. Nothing stored is sample data; anything unreadable or from another version falls back to sample data
// and is reported as recovered, so the caller can keep a copy of the raw text.
export function readState(raw: string | null): { state: OrbyState; recovered: boolean } {
  if (raw === null) return { state: sampleState(), recovered: false }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (isOrbyState(parsed)) {
      // Debts saved before period payments existed have no paid map; they start with none.
      return { state: { ...parsed, debts: parsed.debts.map(d => ({ ...d, paid: d.paid ?? {} })) }, recovered: false }
    }
  } catch {
    // Unparseable JSON is handled below like any other invalid blob.
  }
  return { state: sampleState(), recovered: true }
}

export function loadState(raw: string | null): OrbyState {
  return readState(raw).state
}

// Copies the raw text once; an existing backup is kept, since it is the older copy of the user's data.
export function keepUnreadableBackup(storage: Pick<Storage, 'getItem' | 'setItem'>, raw: string): void {
  if (storage.getItem(BACKUP_KEY) === null) storage.setItem(BACKUP_KEY, raw)
}

export type OrbyAction =
  | { type: 'hydrate'; state: OrbyState }
  | { type: 'addExpense'; id: string; date: string; today: string; amount: number; category: Category; accountId: string; note?: string; litres?: number }
  | { type: 'addIncome'; id: string; date: string; today: string; amount: number; category: 'salary' | 'extra-income'; accountId: string }
  | { type: 'addTransfer'; id: string; date: string; today: string; amount: number; fromId: string; toId: string; note?: string }
  | { type: 'confirmPaid'; id: string; today: string; commitmentId: string; accountId: string }
  | { type: 'payDebt'; id: string; today: string; debtId: string; accountId: string }
  | { type: 'setPhoto'; dataUrl?: string }
  | { type: 'setModule'; key: 'debts' | 'investments'; on: boolean }
  | { type: 'addPlannerEntry'; id: string; entry: PlannerInput }
  | { type: 'updatePlannerEntry'; id: string; entry: PlannerInput }
  | { type: 'removePlannerEntry'; id: string }
  | { type: 'setSchedule'; schedule: SchedulePattern }
  | { type: 'setName'; name: string }

const NAME_MAX = 60
// The same rule the date inputs enforce: a real calendar date, and not after today.
const validDate = (date: string, today: string): boolean => isDate(date) && date <= today

// Only checked input is stored: the title is trimmed, and absent times are left out rather than stored as text.
function toPlannerEntry(id: string, e: PlannerInput) {
  return { id, date: e.date, title: e.title.trim(), kind: e.kind, start: e.start, end: e.end }
}

export function orbyReducer(state: OrbyState, action: OrbyAction): OrbyState {
  switch (action.type) {
    case 'hydrate':
      return action.state
    case 'addExpense':
      if (!validMoney(action.amount) || !validDate(action.date, action.today)) return state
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
      if (!validMoney(action.amount) || !validDate(action.date, action.today)) return state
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
      if (
        !validMoney(action.amount) ||
        !validDate(action.date, action.today) ||
        action.fromId === action.toId ||
        !known(action.fromId) ||
        !known(action.toId)
      )
        return state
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
    case 'payDebt': {
      // Recorded like a commitment: one expense per period, from the chosen account.
      const d = state.debts.find(x => x.id === action.debtId)
      const key = periodKey(new Date(`${action.today}T00:00:00Z`), state.payday)
      if (!d || d.paid?.[key] !== undefined || !state.accounts.some(a => a.id === action.accountId)) return state
      return {
        ...state,
        debts: state.debts.map(x => (x.id === d.id ? { ...x, paid: { ...x.paid, [key]: action.accountId } } : x)),
        txns: [
          ...state.txns,
          { id: action.id, date: action.today, amount: d.monthlyDue, type: 'expense', accountId: action.accountId, category: 'other', note: d.name },
        ],
      }
    }
    case 'setPhoto':
      if (action.dataUrl !== undefined && !PHOTO.test(action.dataUrl)) return state
      return { ...state, profile: { ...state.profile, photo: action.dataUrl } }
    case 'setModule':
      return { ...state, modules: { ...state.modules, [action.key]: action.on } }
    case 'addPlannerEntry':
      if (checkPlannerInput(action.entry)) return state
      return { ...state, planner: [...state.planner, toPlannerEntry(action.id, action.entry)] }
    case 'updatePlannerEntry':
      if (checkPlannerInput(action.entry) || !state.planner.some(e => e.id === action.id)) return state
      return {
        ...state,
        // Replaces the whole entry so a removed time really goes; done and other untouched fields are kept.
        planner: state.planner.map(e => (e.id === action.id ? { ...e, ...toPlannerEntry(action.id, action.entry) } : e)),
      }
    case 'removePlannerEntry':
      if (!state.planner.some(e => e.id === action.id)) return state
      return { ...state, planner: state.planner.filter(e => e.id !== action.id) }
    case 'setSchedule':
      if (scheduleError(action.schedule)) return state
      return { ...state, schedule: action.schedule }
    case 'setName': {
      const name = action.name.trim()
      if (name === '' || name.length > NAME_MAX) return state
      return { ...state, profile: { ...state.profile, name } }
    }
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
  addPlannerEntry(i: PlannerInput): void
  updatePlannerEntry(id: string, i: PlannerInput): void
  removePlannerEntry(id: string): void
  setSchedule(s: SchedulePattern): void
  setName(name: string): void
  payDebt(debtId: string, accountId: string): void
  // True when the first read found saved data that could not be used, so sample data is shown instead.
  recovered: boolean
  dismissRecovered(): void
  // True when the last write to this device's storage failed (for example, the quota is full).
  saveError: boolean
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

// Save status lives outside React state, like the theme: the write happens in an effect, and a
// setState there would cascade a render.
let saveFailed = false
const saveListeners = new Set<() => void>()
function setSaveFailed(v: boolean): void {
  if (v === saveFailed) return
  saveFailed = v
  saveListeners.forEach(notify => notify())
}
function subscribeSave(onChange: () => void): () => void {
  saveListeners.add(onChange)
  return () => {
    saveListeners.delete(onChange)
  }
}

// Storage can refuse access, so a failed backup is skipped rather than thrown into the render.
function backupUnreadable(raw: string): void {
  try {
    keepUnreadableBackup(localStorage, raw)
  } catch {
    // No storage to back up to; the sample data still shows.
  }
}

export function OrbyProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(orbyStoreReducer, null)
  // A reducer rather than useState, so the read result can be set from the mount effect without a cascading render.
  const [recovered, setRecovered] = useReducer((_: boolean, next: boolean) => next, false)
  const saveError = useSyncExternalStore(subscribeSave, () => saveFailed, () => false)

  // Read storage only after mount, so server and client render the same markup.
  useEffect(() => {
    const raw = readStored()
    const read = readState(raw)
    // The backup is written before the first save below replaces the unreadable blob.
    if (read.recovered && raw !== null) backupUnreadable(raw)
    setRecovered(read.recovered)
    dispatch({ type: 'hydrate', state: read.state })
  }, [])

  useEffect(() => {
    if (state === null) return
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
      setSaveFailed(false)
    } catch {
      // Quota or privacy mode: the change stays in memory for this visit, and the UI says so.
      setSaveFailed(true)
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
                today: todayISO(),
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
                today: todayISO(),
                amount: i.amount,
                category: i.category,
                accountId: i.accountId,
              }),
            addTransfer: i =>
              dispatch({
                type: 'addTransfer',
                id: newId(),
                date: i.date ?? todayISO(),
                today: todayISO(),
                amount: i.amount,
                fromId: i.fromId,
                toId: i.toId,
                note: i.note,
              }),
            confirmPaid: (commitmentId, accountId) =>
              dispatch({ type: 'confirmPaid', id: newId(), today: todayISO(), commitmentId, accountId }),
            payDebt: (debtId, accountId) => dispatch({ type: 'payDebt', id: newId(), today: todayISO(), debtId, accountId }),
            recovered,
            dismissRecovered: () => setRecovered(false),
            setPhoto: dataUrl => dispatch({ type: 'setPhoto', dataUrl }),
            setModule: (key, on) => dispatch({ type: 'setModule', key, on }),
            addPlannerEntry: i => dispatch({ type: 'addPlannerEntry', id: newId(), entry: i }),
            updatePlannerEntry: (id, i) => dispatch({ type: 'updatePlannerEntry', id, entry: i }),
            removePlannerEntry: id => dispatch({ type: 'removePlannerEntry', id }),
            setSchedule: schedule => dispatch({ type: 'setSchedule', schedule }),
            setName: name => dispatch({ type: 'setName', name }),
            saveError,
          },
    [state, saveError, recovered],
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

// For chrome outside the gate (the nav), which must render before the stored state is read.
export function useOrbyOptional(): OrbyApi | null {
  return useContext(OrbyContext)
}
