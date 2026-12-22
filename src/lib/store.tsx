'use client'

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { isLanguage, type Language } from './languages'
import { checkPlannerInput, type PlannerInput } from './planner'
import { checkTaskInput, toTask, type TaskInput } from './tasks'
import { logWeight, validKg } from './fitness'
import { checkWishInput, toWish, type WishInput } from './wishlist'
import { isTimeZone } from './reminders'
import {
  applyPurchase,
  applySale,
  checkFd,
  checkPurchase,
  checkSale,
  normalSymbol,
  saleCash,
  sameCurrency,
  spendSaleCash,
  toFd,
  undoSale,
  updatePrice,
  type FdInput,
  type PurchaseInput,
  type SaleInput,
} from './investing'
import { debtDues, localToday, periodOccurrences } from './money'
import { emptyState, sampleState, THEMES, type AccountLock, type ModuleKey, type OrbyState, type Theme } from './sample-data'
import { scheduleError } from './schedule'
import { checkAccountInput, toAccount, type AccountInput } from './accounts'
import { BUDGET_CATEGORIES, checkGoalInput, moveGoalMoney, toGoal, type GoalInput } from './goals'
import { isDate, isLock, KEY, keepUnreadableBackup, PHOTO, readState, REVISION_KEY, UNSENT_KEY, validMoney } from './saved-state'
import { makePatch } from './state-patch'
import type { Category, Holding, SchedulePattern, Transaction } from './types'
import type { GrowwSnapshot } from './groww'
import { checkSubscription, toSubscription, type SubscriptionInput } from './subscriptions'
import { NOTE_MAX, type StatementRow } from './statement'
import { balances, checkBill, checkFriend, emptyBook, isUpi, toBill, type BillInput } from './split'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from './categories'
import { EMPTY_ORBIT, isOrbit, type Orbit } from './orbit'
import { rateChanged, readFx, type UsdInr } from './fx'

export { sampleState }
export type { OrbyState }
export { BACKUP_KEY, keepUnreadableBackup, loadState, readState } from './saved-state'

export type OrbyAction =
  | { type: 'hydrate'; state: OrbyState }
  | { type: 'reset'; today: Date }
  | { type: 'setTheme'; theme: Theme }
  | { type: 'setSetup'; setup: OrbyState['setup'] }
  | { type: 'setPay'; payday: number; setAside: number }
  | { type: 'setLanguage'; language: Language | null }
  | { type: 'setTimezone'; timezone: string }
  | { type: 'setUsdInr'; rate: number; date: string }
  | { type: 'setLock'; lock: AccountLock | null }
  | { type: 'setEmailReminders'; on: boolean }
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
      past?: boolean
    }
  | {
      type: 'addIncome'
      id: string
      date: string
      today: string
      amount: number
      category: 'salary' | 'extra-income'
      accountId: string
      past?: boolean
    }
  | {
      type: 'addTransfer'
      id: string
      date: string
      today: string
      amount: number
      fromId: string
      toId: string
      note?: string
      past?: boolean
    }
  | { type: 'setReversed'; id: string; reversed: boolean }
  | { type: 'removeTxn'; id: string }
  | { type: 'confirmPaid'; id: string; today: string; commitmentId: string; accountId: string; month: string }
  | { type: 'payDebt'; id: string; today: string; debtId: string; accountId: string; month: string }
  | { type: 'setPhoto'; dataUrl?: string }
  | { type: 'setModule'; key: ModuleKey; on: boolean }
  | { type: 'addPlannerEntry'; id: string; entry: PlannerInput }
  | { type: 'updatePlannerEntry'; id: string; entry: PlannerInput }
  | { type: 'removePlannerEntry'; id: string }
  | { type: 'togglePlannerEntry'; id: string }
  | { type: 'orbit'; change: (o: Orbit) => Orbit }
  | { type: 'setSchedule'; schedule: SchedulePattern }
  | { type: 'setName'; name: string }
  | { type: 'addTask'; id: string; today: string; entry: TaskInput }
  | { type: 'updateTask'; id: string; entry: TaskInput }
  | { type: 'toggleTask'; id: string; today: string }
  | { type: 'removeTask'; id: string }
  | { type: 'addPurchase'; id: string; today: string; entry: PurchaseInput; fromSales?: number }
  | { type: 'sellHolding'; id: string; today: string; entry: SaleInput }
  | { type: 'undoSale'; id: string }
  | { type: 'toggleHoliday'; date: string }
  | { type: 'logWeight'; date: string; kg: number }
  | { type: 'removeWeight'; date: string }
  | { type: 'setWeightGoal'; kg: number | undefined }
  | { type: 'addWish'; id: string; today: string; input: WishInput }
  | { type: 'updateWish'; id: string; input: WishInput }
  | { type: 'toggleWishBought'; id: string }
  | { type: 'removeWish'; id: string }
  | { type: 'withdrawSaleCash'; kind: Holding['kind'] }
  | { type: 'setPrice'; id: string; today: string; price: number }
  | { type: 'setGrowwPrice'; id: string; today: string; price: number | null }
  | { type: 'addFd'; id: string; today: string; entry: FdInput }
  | { type: 'addAccount'; id: string; entry: AccountInput }
  | { type: 'removeAccount'; id: string }
  | { type: 'setMinBalance'; id: string; amount: number }
  | { type: 'setBudget'; category: Category; amount: number }
  | { type: 'addGoal'; id: string; today: string; entry: GoalInput }
  | { type: 'moveGoalMoney'; id: string; amount: number }
  | { type: 'removeGoal'; id: string }
  | { type: 'removeHolding'; id: string }
  | { type: 'addSubscription'; id: string; entry: SubscriptionInput }
  | { type: 'removeCommitment'; id: string }
  | { type: 'ignoreRepeat'; key: string }
  | { type: 'addFriend'; id: string; name: string; upi: string }
  | { type: 'updateFriend'; id: string; name: string; upi: string }
  | { type: 'removeFriend'; id: string }
  | { type: 'setMyUpi'; upi: string }
  | { type: 'addSplit'; id: string; today: string; input: BillInput }
  | { type: 'removeSplit'; id: string }
  | { type: 'settle'; id: string; today: string; friendId: string; amount: number; dir: 'in' | 'out' }
  | { type: 'removeSettlement'; id: string }
  | { type: 'importTxns'; ids: string[]; today: string; accountId: string; rows: StatementRow[]; past: boolean }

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
    // Start fresh: every entry gone, totals at zero; only the name, photo and look stay.
    case 'reset':
      return { ...emptyState(action.today, state.profile), theme: state.theme, language: state.language }
    case 'setTheme':
      return THEMES.includes(action.theme) ? { ...state, theme: action.theme } : state
    case 'setSetup':
      return { ...state, setup: action.setup }
    case 'setPay':
      if (!Number.isInteger(action.payday) || action.payday < 1 || action.payday > 31) return state
      if (!Number.isSafeInteger(action.setAside) || action.setAside < 0) return state
      return { ...state, payday: action.payday, savings: { mode: 'amount', value: action.setAside } }
    case 'setLanguage': // English is no language set
      return action.language && !isLanguage(action.language) ? state : { ...state, language: action.language ?? undefined }
    case 'setTimezone':
      return isTimeZone(action.timezone) ? { ...state, timezone: action.timezone } : state
    case 'setLock': {
      if (action.lock === null) {
        const { lock: _gone, ...rest } = state // eslint-disable-line @typescript-eslint/no-unused-vars
        return rest
      }
      return isLock(action.lock) ? { ...state, lock: action.lock } : state
    }
    case 'setUsdInr': {
      const fx = readFx({ date: action.date, rates: { INR: action.rate } })
      return fx && rateChanged(state.usdInr, fx) ? { ...state, usdInr: fx } : state
    }
    case 'setEmailReminders': {
      const next = { ...state }
      if (action.on) delete next.emailReminders
      else next.emailReminders = false
      return next
    }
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
            ...pastFlag(action),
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
            ...pastFlag(action),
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
            ...pastFlag(action),
          },
        ],
      }
    }
    case 'confirmPaid': {
      // Marks one occurrence: the month must be an occurrence in the period holding today.
      const today = new Date(`${action.today}T00:00:00Z`)
      const c = state.commitments.find(x => x.id === action.commitmentId)
      const occurrence = c && periodOccurrences(c.dueDay, today, state.payday).find(o => o.month === action.month)
      if (!c || !occurrence || c.paid[occurrence.month] !== undefined || !state.accounts.some(a => a.id === action.accountId)) return state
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
    case 'togglePlannerEntry':
      return { ...state, planner: state.planner.map(e => (e.id === action.id ? { ...e, done: !e.done } : e)) }
    // A change that would not load again (too long, out of range) is refused here, never saved.
    case 'orbit': {
      const next = action.change(state.orbit ?? EMPTY_ORBIT)
      return isOrbit(next) ? { ...state, orbit: next } : state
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
      const next = { ...toTask(t.id, action.entry, t.createdAt), done: t.done, doneOn: t.doneOn }
      return { ...state, tasks: state.tasks.map(x => (x.id === t.id ? next : x)) }
    }
    case 'toggleTask':
      if (!state.tasks.some(x => x.id === action.id)) return state
      return {
        ...state,
        tasks: state.tasks.map(x => (x.id === action.id ? { ...x, done: !x.done, doneOn: x.done ? undefined : action.today } : x)),
      }
    case 'removeTask':
      if (!state.tasks.some(x => x.id === action.id)) return state
      return { ...state, tasks: state.tasks.filter(x => x.id !== action.id) }
    case 'addPurchase': {
      if (checkPurchase(action.entry, action.today)) return state
      // Part or all of it can be paid from money left by sales in the same currency, oldest sales first.
      const from = action.fromSales ?? 0
      const sales = state.sales ?? []
      const of = (k: Holding['kind']) => sameCurrency(k, action.entry.kind)
      const cost = Math.round(action.entry.quantity * action.entry.price)
      if (from !== 0 && (!Number.isSafeInteger(from) || from < 0 || from > cost || from > saleCash(sales, of))) return state
      return {
        ...state,
        holdings: applyPurchase(state.holdings, action.entry, action.id),
        sales: from > 0 ? spendSaleCash(sales, of, from, normalSymbol(action.entry.symbol)) : state.sales,
      }
    }
    case 'sellHolding': {
      if (checkSale(state.holdings, action.entry, action.today)) return state
      const { holdings, sale } = applySale(state.holdings, action.entry, action.id)
      return { ...state, holdings, sales: [...(state.sales ?? []), sale] }
    }
    case 'undoSale': {
      // Only while none of its money has been used, so nothing bought with it is left unpaid for.
      const sale = state.sales?.find(s => s.id === action.id)
      if (!sale || sale.uses.length > 0) return state
      return { ...state, holdings: undoSale(state.holdings, sale), sales: state.sales!.filter(s => s.id !== action.id) }
    }
    case 'toggleHoliday': {
      if (!isDate(action.date)) return state
      const days = state.holidays ?? []
      return {
        ...state,
        holidays: days.includes(action.date) ? days.filter(d => d !== action.date) : [...days, action.date].sort(),
      }
    }
    case 'logWeight':
      if (!isDate(action.date) || !validKg(action.kg)) return state
      return { ...state, weights: logWeight(state.weights ?? [], action.date, action.kg) }
    case 'removeWeight':
      return { ...state, weights: (state.weights ?? []).filter(w => w.date !== action.date) }
    case 'setWeightGoal':
      if (action.kg !== undefined && !validKg(action.kg)) return state
      return { ...state, weightGoal: action.kg }
    case 'addWish':
      if (checkWishInput(action.input)) return state
      return { ...state, wishlist: [...(state.wishlist ?? []), toWish(action.id, action.today, action.input)] }
    case 'updateWish': {
      const old = state.wishlist?.find(w => w.id === action.id)
      if (!old || checkWishInput(action.input)) return state
      const next = { ...toWish(old.id, old.added, action.input), ...(old.bought ? { bought: true as const } : {}) }
      return { ...state, wishlist: state.wishlist!.map(w => (w.id === action.id ? next : w)) }
    }
    case 'toggleWishBought':
      return {
        ...state,
        wishlist: (state.wishlist ?? []).map(w => {
          if (w.id !== action.id) return w
          if (!w.bought) return { ...w, bought: true as const }
          const rest = { ...w }
          delete rest.bought
          return rest
        }),
      }
    case 'removeWish':
      return { ...state, wishlist: (state.wishlist ?? []).filter(w => w.id !== action.id) }
    case 'withdrawSaleCash': {
      const sales = state.sales ?? []
      const of = (k: Holding['kind']) => k === action.kind
      const left = saleCash(sales, of)
      return left > 0 ? { ...state, sales: spendSaleCash(sales, of, left, '') } : state
    }
    case 'setGrowwPrice': {
      // A Groww holding's price, typed in; null goes back to Groww's own.
      if (!action.id.startsWith('groww-') || (action.price !== null && !validMoney(action.price))) return state
      const prices = { ...state.growwPrices }
      if (action.price === null) delete prices[action.id]
      else prices[action.id] = { price: action.price, date: action.today }
      return { ...state, growwPrices: prices }
    }
    case 'setPrice':
      // Today's price only; Groww holdings never reach here, as they are not part of the saved state.
      return { ...state, holdings: state.holdings.map(h => (h.id === action.id ? updatePrice(h, action.price, action.today) : h)) }
    case 'addFd':
      if (checkFd(action.entry, action.today)) return state
      return { ...state, fds: [...state.fds, toFd(action.id, action.entry)] }
    case 'addAccount':
      if (checkAccountInput(action.entry)) return state
      return { ...state, accounts: [...state.accounts, toAccount(action.id, action.entry)] }
    case 'removeAccount':
      // Its past entries stay, so spending history and the other side of each transfer are unchanged.
      return { ...state, accounts: state.accounts.filter(a => a.id !== action.id) }
    case 'setMinBalance':
      // 0 clears it.
      if (!Number.isSafeInteger(action.amount) || action.amount < 0) return state
      return {
        ...state,
        accounts: state.accounts.map(a => (a.id === action.id ? { ...a, minBalance: action.amount || undefined } : a)),
      }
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
    case 'removeHolding':
      // Groww holdings are Groww's to change: they are rebuilt from Groww on every load.
      if (action.id.startsWith('groww-')) return state
      return { ...state, holdings: state.holdings.filter(h => h.id !== action.id) }
    case 'removeGoal':
      return { ...state, goals: state.goals.filter(g => g.id !== action.id) }
    // A bank statement's chosen rows (statement.ts). Each is checked like a hand-typed entry; any that fails is left
    // out rather than spoiling the rest. `past`: the account's opening balance already counts them.
    case 'importTxns': {
      if (!state.accounts.some(a => a.id === action.accountId)) return state
      const added = action.rows.flatMap((r, i): Transaction[] => {
        const kinds = r.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
        if (!action.ids[i] || !validMoney(r.amount) || !validDate(r.date, action.today) || !kinds.includes(r.category)) return []
        const note = r.note.trim().slice(0, NOTE_MAX)
        return [
          {
            id: action.ids[i],
            date: r.date,
            amount: r.amount,
            type: r.type,
            accountId: action.accountId,
            category: r.category,
            ...(note ? { note } : {}),
            ...pastFlag({ past: action.past, date: r.date, today: action.today }),
          },
        ]
      })
      return added.length ? { ...state, txns: [...state.txns, ...added] } : state
    }
    case 'addFriend': {
      const b = state.split ?? emptyBook()
      if (checkFriend(action.name, action.upi, b)) return state
      const friend = { id: action.id, name: action.name.trim(), ...(action.upi.trim() ? { upi: action.upi.trim() } : {}) }
      return { ...state, split: { ...b, friends: [...b.friends, friend] } }
    }
    case 'updateFriend': {
      const b = state.split
      if (!b?.friends.some(f => f.id === action.id) || checkFriend(action.name, action.upi, b, action.id)) return state
      const friend = { id: action.id, name: action.name.trim(), ...(action.upi.trim() ? { upi: action.upi.trim() } : {}) }
      return { ...state, split: { ...b, friends: b.friends.map(f => (f.id === action.id ? friend : f)) } }
    }
    // Only once nothing is owed either way; their past bills stay on record.
    case 'removeFriend': {
      const b = state.split
      if (!b || (balances(b)[action.id] ?? 0) !== 0) return state
      return { ...state, split: { ...b, friends: b.friends.filter(f => f.id !== action.id) } }
    }
    case 'setMyUpi': {
      const b = state.split ?? emptyBook()
      const upi = action.upi.trim()
      if (upi && !isUpi(upi)) return state
      const next = { ...b }
      if (upi) next.myUpi = upi
      else delete next.myUpi
      return { ...state, split: next }
    }
    case 'addSplit': {
      const b = state.split ?? emptyBook()
      if (checkBill(action.input, b, action.today)) return state
      return { ...state, split: { ...b, bills: [...b.bills, toBill(action.id, action.input)] } }
    }
    case 'removeSplit':
      return state.split ? { ...state, split: { ...state.split, bills: state.split.bills.filter(x => x.id !== action.id) } } : state
    case 'settle': {
      const b = state.split
      if (!b?.friends.some(f => f.id === action.friendId) || !validMoney(action.amount)) return state
      const s = { id: action.id, date: action.today, friendId: action.friendId, amount: action.amount, dir: action.dir }
      return { ...state, split: { ...b, settlements: [...b.settlements, s] } }
    }
    case 'removeSettlement':
      return state.split
        ? { ...state, split: { ...state.split, settlements: state.split.settlements.filter(x => x.id !== action.id) } }
        : state
    case 'ignoreRepeat':
      return action.key && !state.ignoredRepeats?.includes(action.key)
        ? { ...state, ignoredRepeats: [...(state.ignoredRepeats ?? []), action.key.slice(0, 80)] }
        : state
    case 'addSubscription':
      if (
        checkSubscription(
          action.entry,
          state.accounts.map(a => a.id),
        )
      )
        return state
      return { ...state, commitments: [...state.commitments, toSubscription(action.id, action.entry)] }
    case 'setReversed':
      return {
        ...state,
        txns: state.txns.map(t => {
          if (t.id !== action.id) return t
          const next = { ...t }
          if (action.reversed) next.reversed = true
          else delete next.reversed
          return next
        }),
      }
    // Gone for good, for an entry made by mistake; Reverse is the way to keep it on record.
    case 'removeTxn':
      return { ...state, txns: state.txns.filter(t => t.id !== action.id) }
    case 'removeCommitment':
      return { ...state, commitments: state.commitments.filter(c => c.id !== action.id) }
    case 'setName': {
      const name = action.name.trim()
      if (name === '' || name.length > NAME_MAX) return state
      return { ...state, profile: { ...state.profile, name } }
    }
  }
}

// Null until the stored state is read on the client, so nothing clock- or storage-dependent renders on the server.
// Only an entry dated before today can be history the balance already holds.
const pastFlag = (a: { past?: boolean; date: string; today: string }) => (a.past && a.date < a.today ? { past: true as const } : {})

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
  addExpense(i: {
    amount: number
    category: Category
    accountId: string
    note?: string
    litres?: number
    date?: string
    past?: boolean
  }): void
  addIncome(i: { amount: number; category: 'salary' | 'extra-income'; accountId: string; date?: string; past?: boolean }): void
  addTransfer(i: { amount: number; fromId: string; toId: string; note?: string; date?: string; past?: boolean }): void
  // Every transaction, reversed ones included; state.txns leaves reversed ones out so nothing counts them.
  allTxns: Transaction[]
  setReversed(id: string, reversed: boolean): void
  removeTxn(id: string): void
  confirmPaid(commitmentId: string, accountId: string, month: string): void
  setPhoto(dataUrl?: string): void
  setModule(k: ModuleKey, on: boolean): void
  addPlannerEntry(i: PlannerInput): string // the new entry's id
  togglePlannerEntry(id: string): void
  changeOrbit(change: (o: Orbit) => Orbit): void
  updatePlannerEntry(id: string, i: PlannerInput): void
  removePlannerEntry(id: string): void
  setSchedule(s: SchedulePattern): void
  setName(name: string): void
  startFresh(): void
  // The saved state as it is, for a backup file (state above has Groww merged in and undone entries left out).
  backup(): OrbyState
  // Replaces everything with a checked backup; it syncs to every device like any other change.
  restore(next: OrbyState): void
  // Turns the app lock on, changes it, or (null) turns it off, on every device.
  setLock(lock: AccountLock | null): void
  setTheme(theme: Theme): void
  setSetup(setup: OrbyState['setup']): void // undefined: finished
  setPay(payday: number, setAside: number): void // paise kept out of safe to spend each month
  setLanguage(language: Language | null): void
  setEmailReminders(on: boolean): void
  addTask(i: TaskInput): string // the new task's id
  updateTask(id: string, i: TaskInput): void
  toggleTask(id: string): void
  removeTask(id: string): void
  payDebt(debtId: string, accountId: string, month: string): void
  addPurchase(i: PurchaseInput, fromSales?: number): void
  sellHolding(i: SaleInput): void
  undoSale(id: string): void
  toggleHoliday(date: string): void
  logWeight(date: string, kg: number): void
  removeWeight(date: string): void
  setWeightGoal(kg: number | undefined): void
  addWish(input: WishInput): void
  updateWish(id: string, input: WishInput): void
  toggleWishBought(id: string): void
  removeWish(id: string): void
  withdrawSaleCash(kind: Holding['kind']): void
  setPrice(holdingId: string, price: number): void
  setGrowwPrice(holdingId: string, price: number | null): void
  addFd(i: FdInput): void
  addAccount(i: AccountInput): void
  removeAccount(id: string): void
  setMinBalance(id: string, amount: number): void
  setBudget(category: Category, amount: number): void
  addGoal(i: GoalInput): void
  moveGoalMoney(id: string, amount: number): void
  removeGoal(id: string): void
  removeHolding(id: string): void
  addSubscription(i: SubscriptionInput): void
  removeCommitment(id: string): void
  ignoreRepeat(key: string): void
  addFriend(name: string, upi: string): void
  updateFriend(id: string, name: string, upi: string): void
  removeFriend(id: string): void
  setMyUpi(upi: string): void
  addSplit(input: BillInput): void
  removeSplit(id: string): void
  settle(friendId: string, amount: number, dir: 'in' | 'out'): void
  removeSettlement(id: string): void
  importTxns(accountId: string, rows: StatementRow[], past: boolean): number
  // True when the first read found saved data that could not be used, so sample data is shown instead.
  recovered: boolean
  // True when that unreadable copy was written to a backup key; false if it could not be kept.
  recoveredCopyKept: boolean
  dismissRecovered(): void
  // True when the last write to this device's storage failed (for example, the quota is full).
  saveError: boolean
  // True when the last copy to the account failed; this device still has the change.
  syncError: boolean
  // True when another device had saved first, so its newer copy replaced this device's last change.
  replaced: boolean
  dismissReplaced(): void
  // Sends any waiting change to the account now (before signing out, say).
  saveNow(): Promise<void>
  // Holdings from Groww (in state.holdings when connected) and how fetching them went.
  groww: GrowwFeed
  refreshGroww(): void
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

export type GrowwFeed =
  | { status: 'loading' }
  | { status: 'off' } // no keys set, or this is not the owner's account
  | ({ status: 'ok'; at: number; refreshing?: boolean } & GrowwSnapshot)
  | { status: 'error'; message: string }

// With Groww connected, Groww is the only source of holdings: everything typed in by hand (sample data included) is
// set aside, here and in net worth. Pure: the saved state keeps them, and they come back if Groww is turned off.
export function withGroww(state: OrbyState, feed: GrowwFeed): OrbyState {
  if (feed.status !== 'ok') return state
  // Groww owns Indian stocks; US stocks and funds stay as entered by hand.
  // A price typed in for a Groww holding stands in for Groww's until it is cleared.
  const priced = feed.holdings.map(h => {
    const own = state.growwPrices?.[h.id]
    return own ? { ...h, price: own.price, priceDate: own.date } : h
  })
  return { ...state, holdings: [...priced, ...state.holdings.filter(h => h.kind !== 'in-stock')] }
}

// Never throws: any failure becomes a feed the screen can explain.
function fetchGroww(refresh: boolean): Promise<GrowwFeed> {
  return fetch(refresh ? '/api/groww?refresh' : '/api/groww', { cache: 'no-store' })
    .then(res => (res.ok ? res.json() : { status: 'off' }))
    .then((body: GrowwFeed) => (body.status === 'ok' || body.status === 'error' ? body : { status: 'off' as const }))
    .catch(() => ({ status: 'error' as const, message: 'Could not reach Groww. Check your connection.' }))
}

type AccountState =
  | { kind: 'saved'; state: OrbyState; raw: unknown; revision: number }
  | { kind: 'empty'; name: string }
  | { kind: 'signed-out' }
  | { kind: 'offline' }

// The account's copy as Orby data, with the same checks and upgrades as data read from the device.
function readAccountCopy(body: { state?: unknown; revision?: unknown; name?: unknown }): AccountState {
  if (body.state === null || body.state === undefined)
    return { kind: 'empty', name: typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '' }
  const read = readState(JSON.stringify(body.state))
  return read.recovered ? { kind: 'offline' } : { kind: 'saved', state: read.state, raw: body.state, revision: Number(body.revision) || 0 }
}

// A phone's connection can hang without failing, so an answer that takes too long counts as none (connect asks again).
const ANSWER_MS = 8000
const RETRY_MS = 10_000
const SAVE_MS = 20_000
async function fetchAccountState(since = 0): Promise<AccountState> {
  try {
    const res = await fetch(`/api/state?since=${since}`, { cache: 'no-store', signal: AbortSignal.timeout(ANSWER_MS) })
    if (res.status === 401) return { kind: 'signed-out' }
    if (!res.ok) return { kind: 'offline' }
    return readAccountCopy(await res.json())
  } catch {
    return { kind: 'offline' }
  }
}

// The unsent marker: which account revision this device's unconfirmed change was made on.
function markUnsent(rev: number | null) {
  try {
    if (rev === null) localStorage.removeItem(UNSENT_KEY)
    else localStorage.setItem(UNSENT_KEY, String(rev))
  } catch {
    // Storage refused: the change still goes up; it just cannot be recovered after a closed page.
  }
}
function rememberRevision(rev: number) {
  try {
    localStorage.setItem(REVISION_KEY, String(rev))
  } catch {
    // Storage refused: a change made offline later is then only kept as a backup copy.
  }
}
function readNumber(key: string): number | null {
  try {
    const v = localStorage.getItem(key)
    return v === null ? null : Number(v)
  } catch {
    return null
  }
}

// Browsers drop keepalive requests over 64 KB, so only small saves use it; larger ones are sent normally.
const KEEPALIVE_MAX = 60_000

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
  // This device's copy as last shown (null until something is), the account revision it was based on when the account
  // could not be reached, and whether it has been changed since.
  const latest = useRef<string | null>(null)
  const base = useRef<number | null>(null)
  const edited = useRef(false)
  // True once the account answered, so changes are copied to it; false until then.
  const synced = useRef(false)
  // The account revision this device's data is based on; a save is refused if the account has moved on since.
  const revision = useRef(0)
  // The account's own copy at that revision. A save sends only what differs from it; null sends everything.
  const confirmed = useRef<unknown>(null)
  // Set when the state shown came from the account itself, so it is not sent straight back.
  const skipPush = useRef(false)
  // The save waiting for its debounce, as the exact text to send.
  const pending = useRef<string | null>(null)
  const pushTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [syncError, setSyncError] = useReducer((_: boolean, next: boolean) => next, false)
  const [replaced, setReplaced] = useReducer((_: boolean, next: boolean) => next, false)

  // Shows the account's copy without echoing it back as a save.
  const adopt = useCallback((account: { state: OrbyState; raw: unknown; revision: number }) => {
    revision.current = account.revision
    confirmed.current = account.raw
    rememberRevision(account.revision)
    skipPush.current = true
    dispatch({ type: 'hydrate', state: account.state })
  }, [])

  // Sends the waiting save now. Resolves when the account has answered (or could not be reached).
  // Saves go one at a time, so each one carries the revision the previous one returned.
  const queue = useRef<Promise<void>>(Promise.resolve())
  // A save that got no answer may still have arrived. It is sent again as it was before anything newer, and the account
  // recognises it, so the newer change is never mistaken for one from another device.
  const unsure = useRef<{ text: string; id: string } | null>(null)
  const send = useCallback(
    async (keepalive: boolean) => {
      while (synced.current) {
        const save = unsure.current ?? (pending.current === null ? null : { text: pending.current, id: newId() })
        if (save === null) return
        if (save.text === pending.current) pending.current = null
        const whole: unknown = JSON.parse(save.text)
        const patch = makePatch(confirmed.current, whole)
        const body = patch ? JSON.stringify(patch) : save.text
        try {
          const res = await fetch('/api/state', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'X-Orby-Revision': String(revision.current), 'X-Orby-Save': save.id },
            body,
            keepalive: keepalive && body.length < KEEPALIVE_MAX,
            signal: AbortSignal.timeout(SAVE_MS),
          })
          // Signed out elsewhere or expired. The change stays on this device, marked unsent, and goes up after signing in.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- leave the app entirely
          if (res.status === 401) return window.location.assign('/sign-in')
          if (res.status >= 500 || res.status === 429) throw new Error('busy')
          const answer = await res.json()
          unsure.current = null
          if (res.ok) {
            revision.current = Number(answer.revision) || revision.current
            confirmed.current = whole
            rememberRevision(revision.current)
            markUnsent(pending.current === null ? null : revision.current)
            setSyncError(false)
            continue // anything that changed meanwhile goes next
          }
          const newer = res.status === 409 ? readAccountCopy(answer) : null
          if (newer?.kind !== 'saved') {
            confirmed.current = null // refused: the next save sends everything, in case the change could not be applied
            return setSyncError(true)
          }
          // Another device saved first. Its copy is shown, and the person is told this device's last change didn't apply.
          pending.current = null
          markUnsent(null)
          adopt(newer)
          setReplaced(true)
          return setSyncError(false)
        } catch {
          // No answer: kept waiting, and tried again below until it gets through.
          unsure.current = save
          pending.current ??= save.text
          return setSyncError(true)
        }
      }
    },
    [adopt],
  )
  const push = useCallback(
    (keepalive = false) => {
      clearTimeout(pushTimer.current)
      queue.current = queue.current.then(() => send(keepalive))
      return queue.current
    },
    [send],
  )
  useEffect(() => {
    if (!syncError) return
    const again = () => void push()
    const id = setInterval(again, RETRY_MS)
    addEventListener('online', again)
    return () => {
      clearInterval(id)
      removeEventListener('online', again)
    }
  }, [syncError, push])

  // Read storage only after mount, so server and client render the same markup. The account's copy wins over this
  // device's; a new account starts from this device's data, which the save effect then copies up.
  // Groww holdings are fetched alongside the account and never saved: Groww stays the one source of truth for them.
  const [groww, setGroww] = useState<GrowwFeed>({ status: 'loading' })
  const loadGroww = useCallback((refresh: boolean) => {
    // A refresh keeps showing the last holdings while it works.
    if (refresh) setGroww(g => (g.status === 'ok' ? { ...g, refreshing: true } : { status: 'loading' }))
    fetchGroww(refresh).then(setGroww)
  }, [])
  useEffect(() => {
    fetchGroww(false).then(feed => startTransition(() => setGroww(feed)))
  }, [])

  // Asks for the account's copy, on opening and again every few seconds until it answers. Without an answer the device's
  // own copy is shown; what changes meanwhile goes up once the account is back, unless another device saved first.
  const connect = useCallback(async () => {
    const raw = latest.current ?? readStored()
    const r = recoverSavedData(raw, backupUnreadable)
    const account = await fetchAccountState()
    if (synced.current) return
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- leave the app entirely; there is no data to show
    if (account.kind === 'signed-out') return window.location.assign('/sign-in')
    // The first render of the whole app is a transition, so React builds it in small slices and the opening orb
    // keeps turning smoothly while it does.
    if (account.kind === 'offline') {
      // With nothing on this device either, the opening screen keeps waiting rather than showing an empty account.
      if (latest.current !== null || raw === null) return
      base.current = readNumber(UNSENT_KEY) ?? readNumber(REVISION_KEY)
      holdFirstSave.current = r.holdFirstSave
      skipPush.current = !r.holdFirstSave
      latest.current = raw
      return startTransition(() => {
        setRecovery({ recovered: r.recovered, copyKept: r.copyKept })
        dispatch({ type: 'hydrate', state: r.state })
      })
    }
    // Read again: the person may have changed something while the answer was on its way.
    const mine = latest.current ?? raw
    const own = mine === null ? null : readState(mine)
    synced.current = true
    // A new account starts empty with its own name, never from what this device holds: on a shared device that
    // could be someone else's money. The device copy is kept in the backup slots.
    if (account.kind === 'empty') {
      if (mine !== null) backupUnreadable(mine)
      return startTransition(() =>
        dispatch({ type: 'hydrate', state: { ...emptyState(localToday(), { name: account.name }), setup: 'new' } }),
      )
    }
    // A change made here that never reached the account (made offline, or the page closed mid-save) is newer than the
    // account's copy, as long as the account has not moved on since: keep it and send it up.
    if (own && !own.recovered && readNumber(UNSENT_KEY) === account.revision) {
      revision.current = account.revision
      confirmed.current = account.raw
      return startTransition(() => dispatch({ type: 'hydrate', state: own.state }))
    }
    // This device's own copy is about to be replaced; keep it in the backup slots so nothing is lost for good.
    if (mine !== null && mine !== JSON.stringify(account.state)) backupUnreadable(mine)
    markUnsent(null)
    if (edited.current) setReplaced(true)
    startTransition(() => adopt(account))
  }, [adopt])
  useEffect(() => {
    const retry = () => void (synced.current || connect())
    retry()
    const id = setInterval(retry, RETRY_MS)
    addEventListener('online', retry)
    return () => {
      clearInterval(id)
      removeEventListener('online', retry)
    }
  }, [connect])

  // Reminder emails go out at this person's own clock time, so the account keeps the zone of the device last used.
  const loaded = state !== null
  const zone = state?.timezone
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (loaded && tz && tz !== zone) dispatch({ type: 'setTimezone', timezone: tz })
  }, [loaded, zone])

  // The day's dollar rate (api/fx), saved with the account so it also holds offline. Applied again whenever the saved
  // one differs, because the account's copy can arrive after this device's and bring an older rate back.
  const [fx, setFx] = useState<UsdInr | null>(null)
  useEffect(() => {
    fetch('/api/fx')
      .then(r => (r.ok ? r.json() : null))
      .then(body => setFx(readFx(body)))
      .catch(() => {})
  }, [])
  const savedRate = state?.usdInr
  useEffect(() => {
    if (fx && savedRate && rateChanged(savedRate, fx)) dispatch({ type: 'setUsdInr', ...fx })
  }, [fx, savedRate])

  // Leaving the tab sends any waiting save at once; coming back picks up changes made on other devices meanwhile.
  useEffect(() => {
    const onVisibility = (e: Event) => {
      if (!synced.current) return void (document.visibilityState === 'visible' && connect())
      // Leaving the page: keepalive lets the save finish after the page is gone.
      if (e.type === 'pagehide' || document.visibilityState === 'hidden') return void push(true)
      if (pending.current !== null) return void push()
      fetchAccountState(revision.current).then(account => {
        if (account.kind === 'saved' && account.revision > revision.current && pending.current === null) adopt(account)
      })
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onVisibility)
    }
  }, [push, adopt, connect])

  useEffect(() => {
    if (state === null) return
    if (holdFirstSave.current) {
      holdFirstSave.current = false
      return
    }
    const text = JSON.stringify(state)
    latest.current = text
    try {
      localStorage.setItem(KEY, text)
      setSaveFailed(false)
    } catch {
      // Quota or privacy mode: the change stays in memory for this visit, and the UI says so.
      setSaveFailed(true)
    }
    if (skipPush.current) {
      skipPush.current = false
      return
    }
    if (!synced.current) {
      edited.current = true
      return markUnsent(base.current)
    }
    // Quick runs of changes (typing, toggles) go up as one save.
    pending.current = text
    markUnsent(revision.current)
    clearTimeout(pushTimer.current)
    pushTimer.current = setTimeout(() => void push(), 800)
  }, [state, push])

  const api = useMemo<OrbyApi | null>(
    () =>
      state === null
        ? null
        : {
            state: withGroww({ ...state, txns: state.txns.filter(t => !t.reversed) }, groww),
            allTxns: state.txns,
            setReversed: (id, reversed) => dispatch({ type: 'setReversed', id, reversed }),
            removeTxn: id => dispatch({ type: 'removeTxn', id }),
            groww,
            refreshGroww: () => loadGroww(true),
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
                past: i.past,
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
                past: i.past,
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
                past: i.past,
              }),
            confirmPaid: (commitmentId, accountId, month) =>
              dispatch({ type: 'confirmPaid', id: newId(), today: todayISO(), commitmentId, accountId, month }),
            payDebt: (debtId, accountId, month) => dispatch({ type: 'payDebt', id: newId(), today: todayISO(), debtId, accountId, month }),
            recovered: recovery.recovered,
            recoveredCopyKept: recovery.copyKept,
            dismissRecovered: () => setRecovery(NO_RECOVERY),
            setPhoto: dataUrl => dispatch({ type: 'setPhoto', dataUrl }),
            setModule: (key, on) => dispatch({ type: 'setModule', key, on }),
            addPlannerEntry: i => {
              const id = newId()
              dispatch({ type: 'addPlannerEntry', id, entry: i })
              return id
            },
            togglePlannerEntry: id => dispatch({ type: 'togglePlannerEntry', id }),
            changeOrbit: change => dispatch({ type: 'orbit', change }),
            updatePlannerEntry: (id, i) => dispatch({ type: 'updatePlannerEntry', id, entry: i }),
            removePlannerEntry: id => dispatch({ type: 'removePlannerEntry', id }),
            setSchedule: schedule => dispatch({ type: 'setSchedule', schedule }),
            setName: name => dispatch({ type: 'setName', name }),
            startFresh: () => dispatch({ type: 'reset', today: localToday() }),
            backup: () => state,
            restore: next => dispatch({ type: 'hydrate', state: next }),
            setLock: lock => dispatch({ type: 'setLock', lock }),
            setTheme: theme => dispatch({ type: 'setTheme', theme }),
            setSetup: setup => dispatch({ type: 'setSetup', setup }),
            setPay: (payday, setAside) => dispatch({ type: 'setPay', payday, setAside }),
            setLanguage: language => dispatch({ type: 'setLanguage', language }),
            setEmailReminders: on => dispatch({ type: 'setEmailReminders', on }),
            addTask: i => {
              const id = newId()
              dispatch({ type: 'addTask', id, today: todayISO(), entry: i })
              return id
            },
            updateTask: (id, i) => dispatch({ type: 'updateTask', id, entry: i }),
            toggleTask: id => dispatch({ type: 'toggleTask', id, today: todayISO() }),
            removeTask: id => dispatch({ type: 'removeTask', id }),
            addPurchase: (i, fromSales) => dispatch({ type: 'addPurchase', id: newId(), today: todayISO(), entry: i, fromSales }),
            sellHolding: i => dispatch({ type: 'sellHolding', id: newId(), today: todayISO(), entry: i }),
            undoSale: id => dispatch({ type: 'undoSale', id }),
            toggleHoliday: date => dispatch({ type: 'toggleHoliday', date }),
            logWeight: (date, kg) => dispatch({ type: 'logWeight', date, kg }),
            removeWeight: date => dispatch({ type: 'removeWeight', date }),
            setWeightGoal: kg => dispatch({ type: 'setWeightGoal', kg }),
            addWish: input => dispatch({ type: 'addWish', id: newId(), today: todayISO(), input }),
            updateWish: (id, input) => dispatch({ type: 'updateWish', id, input }),
            toggleWishBought: id => dispatch({ type: 'toggleWishBought', id }),
            removeWish: id => dispatch({ type: 'removeWish', id }),
            withdrawSaleCash: kind => dispatch({ type: 'withdrawSaleCash', kind }),
            setPrice: (id, price) => dispatch({ type: 'setPrice', id, today: todayISO(), price }),
            setGrowwPrice: (id, price) => dispatch({ type: 'setGrowwPrice', id, today: todayISO(), price }),
            addFd: i => dispatch({ type: 'addFd', id: newId(), today: todayISO(), entry: i }),
            addAccount: i => dispatch({ type: 'addAccount', id: newId(), entry: i }),
            removeAccount: id => dispatch({ type: 'removeAccount', id }),
            setMinBalance: (id, amount) => dispatch({ type: 'setMinBalance', id, amount }),
            setBudget: (category, amount) => dispatch({ type: 'setBudget', category, amount }),
            addGoal: i => dispatch({ type: 'addGoal', id: newId(), today: todayISO(), entry: i }),
            moveGoalMoney: (id, amount) => dispatch({ type: 'moveGoalMoney', id, amount }),
            removeGoal: id => dispatch({ type: 'removeGoal', id }),
            removeHolding: id => dispatch({ type: 'removeHolding', id }),
            addSubscription: entry => dispatch({ type: 'addSubscription', id: newId(), entry }),
            removeCommitment: id => dispatch({ type: 'removeCommitment', id }),
            ignoreRepeat: key => dispatch({ type: 'ignoreRepeat', key }),
            addFriend: (name, upi) => dispatch({ type: 'addFriend', id: newId(), name, upi }),
            updateFriend: (id, name, upi) => dispatch({ type: 'updateFriend', id, name, upi }),
            removeFriend: id => dispatch({ type: 'removeFriend', id }),
            setMyUpi: upi => dispatch({ type: 'setMyUpi', upi }),
            addSplit: input => dispatch({ type: 'addSplit', id: newId(), today: todayISO(), input }),
            removeSplit: id => dispatch({ type: 'removeSplit', id }),
            settle: (friendId, amount, dir) => dispatch({ type: 'settle', id: newId(), today: todayISO(), friendId, amount, dir }),
            removeSettlement: id => dispatch({ type: 'removeSettlement', id }),
            importTxns: (accountId, rows, past) => {
              dispatch({ type: 'importTxns', ids: rows.map(() => newId()), today: todayISO(), accountId, rows, past })
              return rows.length
            },
            saveError,
            syncError,
            replaced,
            dismissReplaced: () => setReplaced(false),
            saveNow: () => push(),
          },
    [state, saveError, syncError, replaced, recovery, groww, loadGroww, push],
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
