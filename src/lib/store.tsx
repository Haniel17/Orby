'use client'

import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { checkPlannerInput, type PlannerInput } from './planner'
import { checkTaskInput, isTask, toTask, type TaskInput } from './tasks'
import { applyPurchase, checkFd, checkPurchase, toFd, type FdInput, type PurchaseInput } from './investing'
import { debtDues, localToday, periodOccurrences } from './money'
import { CATEGORY_LABEL } from './categories'
import { sampleState, type OrbyState } from './sample-data'
import { isIsoDate, isTime, scheduleError } from './schedule'
import { checkAccountInput, guessBank, toAccount, type AccountInput } from './accounts'
import { BUDGET_CATEGORIES, checkGoalInput, moveGoalMoney, toGoal, type GoalInput } from './goals'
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
// Amounts owed or due are never negative.
const isMoney = (x: unknown): boolean => isNum(x) && (x as number) >= 0
// A YYYY-MM-DD text that is a real calendar day: 2026-02-31 is refused by the round trip through Date.
const isDate = (x: unknown): boolean => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const [y, m, d] = x.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}
const isDay = (x: unknown): boolean => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= 31
const isCategory = (x: unknown): boolean => isStr(x) && Object.hasOwn(CATEGORY_LABEL, x as string)
const isOneOf = (x: unknown, values: string[]): boolean => isStr(x) && values.includes(x as string)
const all = (v: unknown, f: (x: unknown) => boolean): boolean => Array.isArray(v) && v.every(f)
// An occurrence month (YYYY-MM of the due date) to the account paid from; absent means nothing was paid.
const isPaidMap = (p: unknown): boolean => p === undefined || (isObj(p) && Object.values(p).every(isStr))
const PHOTO = /^data:image\/(jpeg|png|webp);base64,/
const HOLDING_KINDS = ['in-stock', 'us-stock', 'mutual-fund']
const DEBT_KINDS = ['loan', 'credit-card', 'emi']

const isAccount = (a: unknown) =>
  isObj(a) && isStr(a.id) && isStr(a.nickname) && isNum(a.openingBalance) && (a.bank === undefined || isStr(a.bank))
const isGoal = (g: unknown) =>
  isObj(g) && isStr(g.id) && isStr(g.name) && isNum(g.target) && isNum(g.saved) && (g.due === undefined || isDate(g.due))
const isBudgets = (b: unknown) =>
  isObj(b) && Object.entries(b).every(([k, v]) => BUDGET_CATEGORIES.includes(k as Category) && Number.isSafeInteger(v) && (v as number) > 0)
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
  isMoney(d.owed) &&
  isMoney(d.monthlyDue) &&
  isDay(d.dueDay) &&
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
    all(x.planner, isPlanner) &&
    // Saved before tasks existed: no list, which loads as empty.
    (x.tasks === undefined || all(x.tasks, isTask)) &&
    // Saved before budgets and goals existed: none of either.
    (x.budgets === undefined || isBudgets(x.budgets)) &&
    (x.goals === undefined || all(x.goals, isGoal))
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
      return {
        state: {
          ...parsed,
          // Bank accounts saved before banks existed get theirs from the account name when it is clear.
          accounts: parsed.accounts.map(a => {
            const bank = guessBank(a)
            return bank ? { ...a, bank } : a
          }),
          debts: parsed.debts.map(d => ({ ...d, paid: d.paid ?? {} })),
          tasks: parsed.tasks ?? [],
          budgets: parsed.budgets ?? {},
          goals: parsed.goals ?? [],
        },
        recovered: false,
      }
    }
  } catch {
    // Unparseable JSON is handled below like any other invalid blob.
  }
  return { state: sampleState(), recovered: true }
}

export function loadState(raw: string | null): OrbyState {
  return readState(raw).state
}

const MAX_BACKUPS = 10

// Keeps the raw text under the first free backup key (orby:v1.backup, then .2, .3, ...). Existing copies are never
// overwritten. Returns true only when this text is held: newly written, or already held under some key.
export function keepUnreadableBackup(storage: Pick<Storage, 'getItem' | 'setItem'>, raw: string): boolean {
  try {
    for (let i = 1; i <= MAX_BACKUPS; i++) {
      const key = i === 1 ? BACKUP_KEY : `${BACKUP_KEY}.${i}`
      const held = storage.getItem(key)
      if (held === raw) return true
      if (held === null) {
        storage.setItem(key, raw)
        return true
      }
    }
  } catch {
    // Storage refused the read or write (quota, privacy mode): nothing was kept.
  }
  return false
}

export type OrbyAction =
  | { type: 'hydrate'; state: OrbyState }
  | {
      type: 'addExpense'
      id: string
      date: string
      today: string
      amount: number
      category: Category
      accountId: string
      note?: string
      litres?: number
    }
  | { type: 'addIncome'; id: string; date: string; today: string; amount: number; category: 'salary' | 'extra-income'; accountId: string }
  | { type: 'addTransfer'; id: string; date: string; today: string; amount: number; fromId: string; toId: string; note?: string }
  | { type: 'confirmPaid'; id: string; today: string; commitmentId: string; accountId: string; month: string }
  | { type: 'payDebt'; id: string; today: string; debtId: string; accountId: string; month: string }
  | { type: 'setPhoto'; dataUrl?: string }
  | { type: 'setModule'; key: 'debts' | 'investments'; on: boolean }
  | { type: 'addPlannerEntry'; id: string; entry: PlannerInput }
  | { type: 'updatePlannerEntry'; id: string; entry: PlannerInput }
  | { type: 'removePlannerEntry'; id: string }
  | { type: 'setSchedule'; schedule: SchedulePattern }
  | { type: 'setName'; name: string }
  | { type: 'addTask'; id: string; today: string; entry: TaskInput }
  | { type: 'updateTask'; id: string; entry: TaskInput }
  | { type: 'toggleTask'; id: string }
  | { type: 'removeTask'; id: string }
  | { type: 'addPurchase'; id: string; today: string; entry: PurchaseInput }
  | { type: 'addFd'; id: string; today: string; entry: FdInput }
  | { type: 'addAccount'; id: string; entry: AccountInput }
  | { type: 'setBudget'; category: Category; amount: number }
  | { type: 'addGoal'; id: string; today: string; entry: GoalInput }
  | { type: 'moveGoalMoney'; id: string; amount: number }
  | { type: 'removeGoal'; id: string }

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
          {
            id: action.id,
            date: action.date,
            amount: action.amount,
            type: 'income',
            accountId: action.accountId,
            category: action.category,
          },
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
      // Marks one occurrence: the month must be an occurrence in the period holding today.
      const today = new Date(`${action.today}T00:00:00Z`)
      const c = state.commitments.find(x => x.id === action.commitmentId)
      const occurrence = c && periodOccurrences(c.dueDay, today, state.payday).find(o => o.month === action.month)
      if (!c || !occurrence || c.paid[occurrence.month] !== undefined) return state
      return {
        ...state,
        commitments: state.commitments.map(x => (x.id === c.id ? { ...x, paid: { ...x.paid, [occurrence.month]: action.accountId } } : x)),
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
      // Recorded like a commitment: one expense per occurrence, from the chosen account. It also lowers what is owed.
      const today = new Date(`${action.today}T00:00:00Z`)
      const d = state.debts.find(x => x.id === action.debtId)
      // The occurrence's share of what is owed, as the Finance row and safe to spend show it; the expense and the owed reduction are that amount.
      const amount = d ? (debtDues(d, today, state.payday).find(x => x.occurrence.month === action.month)?.amount ?? 0) : 0
      if (!d || amount <= 0 || !state.accounts.some(a => a.id === action.accountId)) return state
      return {
        ...state,
        debts: state.debts.map(x =>
          x.id === d.id ? { ...x, owed: x.owed - amount, paid: { ...x.paid, [action.month]: action.accountId } } : x,
        ),
        txns: [
          ...state.txns,
          { id: action.id, date: action.today, amount, type: 'expense', accountId: action.accountId, category: 'other', note: d.name },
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
    case 'addTask':
      if (checkTaskInput(action.entry)) return state
      return { ...state, tasks: [...state.tasks, toTask(action.id, action.entry, action.today)] }
    case 'updateTask': {
      const t = state.tasks.find(x => x.id === action.id)
      if (!t || checkTaskInput(action.entry)) return state
      // Rebuilt from the input so a cleared date or reminder really goes; done and createdAt are kept.
      const next = { ...toTask(t.id, action.entry, t.createdAt), done: t.done }
      return { ...state, tasks: state.tasks.map(x => (x.id === t.id ? next : x)) }
    }
    case 'toggleTask':
      if (!state.tasks.some(x => x.id === action.id)) return state
      return { ...state, tasks: state.tasks.map(x => (x.id === action.id ? { ...x, done: !x.done } : x)) }
    case 'removeTask':
      if (!state.tasks.some(x => x.id === action.id)) return state
      return { ...state, tasks: state.tasks.filter(x => x.id !== action.id) }
    case 'addPurchase':
      if (checkPurchase(action.entry, action.today)) return state
      return { ...state, holdings: applyPurchase(state.holdings, action.entry, action.id) }
    case 'addFd':
      if (checkFd(action.entry, action.today)) return state
      return { ...state, fds: [...state.fds, toFd(action.id, action.entry)] }
    case 'addAccount':
      if (checkAccountInput(action.entry)) return state
      return { ...state, accounts: [...state.accounts, toAccount(action.id, action.entry)] }
    case 'setBudget': {
      // 0 clears the limit.
      if (!BUDGET_CATEGORIES.includes(action.category) || !Number.isSafeInteger(action.amount) || action.amount < 0) return state
      const budgets = { ...state.budgets }
      if (action.amount === 0) delete budgets[action.category]
      else budgets[action.category] = action.amount
      return { ...state, budgets }
    }
    case 'addGoal':
      if (checkGoalInput(action.entry, action.today)) return state
      return { ...state, goals: [...state.goals, toGoal(action.id, action.entry)] }
    case 'moveGoalMoney':
      if (!Number.isSafeInteger(action.amount) || action.amount === 0) return state
      return { ...state, goals: state.goals.map(g => (g.id === action.id ? moveGoalMoney(g, action.amount) : g)) }
    case 'removeGoal':
      return { ...state, goals: state.goals.filter(g => g.id !== action.id) }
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
  confirmPaid(commitmentId: string, accountId: string, month: string): void
  setPhoto(dataUrl?: string): void
  setModule(k: 'debts' | 'investments', on: boolean): void
  addPlannerEntry(i: PlannerInput): void
  updatePlannerEntry(id: string, i: PlannerInput): void
  removePlannerEntry(id: string): void
  setSchedule(s: SchedulePattern): void
  setName(name: string): void
  addTask(i: TaskInput): void
  updateTask(id: string, i: TaskInput): void
  toggleTask(id: string): void
  removeTask(id: string): void
  payDebt(debtId: string, accountId: string, month: string): void
  addPurchase(i: PurchaseInput): void
  addFd(i: FdInput): void
  addAccount(i: AccountInput): void
  setBudget(category: Category, amount: number): void
  addGoal(i: GoalInput): void
  moveGoalMoney(id: string, amount: number): void
  removeGoal(id: string): void
  // True when the first read found saved data that could not be used, so sample data is shown instead.
  recovered: boolean
  // True when that unreadable copy was written to a backup key; false if it could not be kept.
  recoveredCopyKept: boolean
  dismissRecovered(): void
  // True when the last write to this device's storage failed (for example, the quota is full).
  saveError: boolean
}

const OrbyContext = createContext<OrbyApi | null>(null)

interface Recovery {
  recovered: boolean
  copyKept: boolean
}
const NO_RECOVERY: Recovery = { recovered: false, copyKept: false }

// Reading or writing storage can throw (privacy modes, quota); the app keeps working in memory.
function readStored(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

// Save status lives outside React state: the write happens in an effect, and a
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

// Storage can refuse access (reading localStorage itself can throw), so that is reported as not kept rather than thrown.
function backupUnreadable(raw: string): boolean {
  try {
    return keepUnreadableBackup(localStorage, raw)
  } catch {
    return false
  }
}

// Startup read: unreadable data is kept (through `keep`) before anything can replace it. When no copy could be kept,
// the first save is held back so the old data stays until the user makes a change.
export function recoverSavedData(
  raw: string | null,
  keep: (raw: string) => boolean,
): { state: OrbyState; recovered: boolean; copyKept: boolean; holdFirstSave: boolean } {
  const read = readState(raw)
  const copyKept = read.recovered && raw !== null && keep(raw)
  return { state: read.state, recovered: read.recovered, copyKept, holdFirstSave: read.recovered && !copyKept }
}

export function OrbyProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(orbyStoreReducer, null)
  // A reducer rather than useState, so the read result can be set from the mount effect without a cascading render.
  const [recovery, setRecovery] = useReducer((_: Recovery, next: Recovery) => next, NO_RECOVERY)
  const saveError = useSyncExternalStore(
    subscribeSave,
    () => saveFailed,
    () => false,
  )

  // Set on startup when unreadable data could not be backed up; cleared by the first save that is skipped.
  const holdFirstSave = useRef(false)

  // Read storage only after mount, so server and client render the same markup.
  useEffect(() => {
    const r = recoverSavedData(readStored(), backupUnreadable)
    holdFirstSave.current = r.holdFirstSave
    setRecovery({ recovered: r.recovered, copyKept: r.copyKept })
    dispatch({ type: 'hydrate', state: r.state })
  }, [])

  useEffect(() => {
    if (state === null) return
    if (holdFirstSave.current) {
      holdFirstSave.current = false
      return
    }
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
            confirmPaid: (commitmentId, accountId, month) =>
              dispatch({ type: 'confirmPaid', id: newId(), today: todayISO(), commitmentId, accountId, month }),
            payDebt: (debtId, accountId, month) => dispatch({ type: 'payDebt', id: newId(), today: todayISO(), debtId, accountId, month }),
            recovered: recovery.recovered,
            recoveredCopyKept: recovery.copyKept,
            dismissRecovered: () => setRecovery(NO_RECOVERY),
            setPhoto: dataUrl => dispatch({ type: 'setPhoto', dataUrl }),
            setModule: (key, on) => dispatch({ type: 'setModule', key, on }),
            addPlannerEntry: i => dispatch({ type: 'addPlannerEntry', id: newId(), entry: i }),
            updatePlannerEntry: (id, i) => dispatch({ type: 'updatePlannerEntry', id, entry: i }),
            removePlannerEntry: id => dispatch({ type: 'removePlannerEntry', id }),
            setSchedule: schedule => dispatch({ type: 'setSchedule', schedule }),
            setName: name => dispatch({ type: 'setName', name }),
            addTask: i => dispatch({ type: 'addTask', id: newId(), today: todayISO(), entry: i }),
            updateTask: (id, i) => dispatch({ type: 'updateTask', id, entry: i }),
            toggleTask: id => dispatch({ type: 'toggleTask', id }),
            removeTask: id => dispatch({ type: 'removeTask', id }),
            addPurchase: i => dispatch({ type: 'addPurchase', id: newId(), today: todayISO(), entry: i }),
            addFd: i => dispatch({ type: 'addFd', id: newId(), today: todayISO(), entry: i }),
            addAccount: i => dispatch({ type: 'addAccount', id: newId(), entry: i }),
            setBudget: (category, amount) => dispatch({ type: 'setBudget', category, amount }),
            addGoal: i => dispatch({ type: 'addGoal', id: newId(), today: todayISO(), entry: i }),
            moveGoalMoney: (id, amount) => dispatch({ type: 'moveGoalMoney', id, amount }),
            removeGoal: id => dispatch({ type: 'removeGoal', id }),
            saveError,
          },
    [state, saveError, recovery],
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
