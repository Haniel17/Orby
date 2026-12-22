// Checks on saved Orby data, shared by the browser store and the server, which must never trust what it is sent.
import { isLanguage } from './languages'
import { isTask } from './tasks'
import { CATEGORY_LABEL } from './categories'
import { emptyState, THEMES, type AccountLock, type OrbyState } from './sample-data'
import { isIsoDate, isTime } from './schedule'
import type { Category } from './types'
import { guessBank } from './accounts'
import { BUDGET_CATEGORIES } from './goals'
import { validKg } from './fitness'
import { checkWishInput, safeLink } from './wishlist'
import { isTimeZone } from './reminders'
import { isOrbit } from './orbit'

export const KEY = 'orby:v1'
// Kept once when saved data cannot be read, so a corrupt blob is never the only copy.
export const BACKUP_KEY = 'orby:v1.backup'
// Set while this device holds a change the account has not confirmed: the account revision the change was made on.
export const UNSENT_KEY = 'orby:v1.unsent'
// The account revision this device's copy came from, so changes made offline can be sent when nothing newer exists.
export const REVISION_KEY = 'orby:v1.revision'
export const LOCK_KEY = 'orby:lock' // the app lock as first made, on one device only; moved into the account on opening
export const LOCK_CRED_KEY = 'orby:lock-cred' // this device's Face ID / fingerprint credential for the app lock

// Signing out: this device's copy, unsent changes, Trail lines and the app lock all belong to the account that leaves.
export function forgetThisDevice() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (k === KEY || k === UNSENT_KEY || k === REVISION_KEY || k === LOCK_KEY || k === LOCK_CRED_KEY || k.startsWith('orby:trail:'))
        localStorage.removeItem(k)
    }
  } catch {
    // Storage refused: the account still signs out, and the copy is replaced by the next account's data.
  }
}

// Shape checks on the fields screens read; a stored blob failing any of them is discarded.
type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null
const isNum = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x)
const isStr = (x: unknown): boolean => typeof x === 'string'
const isBool = (x: unknown): boolean => typeof x === 'boolean'
// Amounts owed or due are never negative.
const isMoney = (x: unknown): boolean => isNum(x) && (x as number) >= 0
// A YYYY-MM-DD text that is a real calendar day: 2026-02-31 is refused by the round trip through Date.
export const isDate = (x: unknown): boolean => {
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
export const PHOTO = /^data:image\/(jpeg|png|webp);base64,/
const HOLDING_KINDS = ['in-stock', 'us-stock', 'mutual-fund']
const DEBT_KINDS = ['loan', 'credit-card', 'emi']

const isAccount = (a: unknown) =>
  isObj(a) &&
  isStr(a.id) &&
  isStr(a.nickname) &&
  isNum(a.openingBalance) &&
  (a.minBalance === undefined || isPaise(a.minBalance)) &&
  (a.bank === undefined || isStr(a.bank))
// A stored wish passes the same checks as a typed one, and its link must already be in safe form.
const isWish = (w: unknown) =>
  isObj(w) &&
  isStr(w.id) &&
  isDate(w.added) &&
  [1, 2, 3].includes(w.priority as number) &&
  (w.bought === undefined || w.bought === true) &&
  (w.link === undefined || (isStr(w.link) && safeLink(w.link as string) === w.link)) &&
  isStr(w.name) &&
  checkWishInput({
    name: w.name as string,
    priority: w.priority as 1,
    price: w.price as number | undefined,
    link: w.link as string | undefined,
  }) === null &&
  (w.name as string).trim() === w.name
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
  isCategory(t.category) &&
  (t.past === undefined || t.past === true) &&
  (t.reversed === undefined || t.reversed === true)
const isCommitment = (c: unknown) =>
  isObj(c) &&
  isStr(c.id) &&
  isStr(c.name) &&
  isStr(c.group) &&
  isNum(c.amount) &&
  isDay(c.dueDay) &&
  isStr(c.accountId) &&
  isObj(c.paid) &&
  (c.remindDays === undefined || (Number.isInteger(c.remindDays) && (c.remindDays as number) >= 0 && (c.remindDays as number) <= 31))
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
const isSale = (s: unknown) =>
  isObj(s) &&
  isStr(s.id) &&
  isOneOf(s.kind, HOLDING_KINDS) &&
  isStr(s.symbol) &&
  isStr(s.name) &&
  isNum(s.quantity) &&
  (s.quantity as number) > 0 &&
  validMoney(s.buyPrice as number) &&
  validMoney(s.price as number) &&
  isDate(s.date) &&
  all(s.uses, u => isObj(u) && isStr(u.symbol) && validMoney(u.amount as number)) &&
  (s.holding === undefined || isHolding(s.holding))
const isFd = (f: unknown) =>
  isObj(f) && isStr(f.id) && isNum(f.principal) && isNum(f.ratePct) && isDate(f.startDate) && isDate(f.maturityDate)
const isOptTime = (x: unknown) => x === undefined || isTime(x)
const isPlanner = (p: unknown) =>
  isObj(p) &&
  isStr(p.id) &&
  isDate(p.date) &&
  isStr(p.title) &&
  (p.done === undefined || isBool(p.done)) &&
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

const isPaise = (n: unknown) => Number.isSafeInteger(n) && (n as number) > 0
const isBook = (b: unknown) =>
  isObj(b) &&
  (b.myUpi === undefined || isStr(b.myUpi)) &&
  all(b.friends, f => isObj(f) && isStr(f.id) && isStr(f.name) && (f.upi === undefined || isStr(f.upi))) &&
  all(
    b.bills,
    x =>
      isObj(x) &&
      isStr(x.id) &&
      isDate(x.date) &&
      isStr(x.title) &&
      isPaise(x.amount) &&
      isStr(x.paidBy) &&
      isObj(x.shares) &&
      Object.values(x.shares).every(v => Number.isSafeInteger(v) && (v as number) >= 0),
  ) &&
  all(
    b.settlements,
    x => isObj(x) && isStr(x.id) && isDate(x.date) && isStr(x.friendId) && isPaise(x.amount) && (x.dir === 'in' || x.dir === 'out'),
  )

// The app lock as saved with the account (app-lock.ts makes it): a PBKDF2 hash and its salt, 4 or 6 digits.
export function isLock(x: unknown): x is AccountLock {
  return (
    isObj(x) &&
    x.v === 1 &&
    isStr(x.salt) &&
    isStr(x.hash) &&
    (x.len === 4 || x.len === 6) &&
    [0, 60, 300].includes(x.after as number) &&
    Object.keys(x).length === 5
  )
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
    (x.theme === undefined || isOneOf(x.theme, THEMES)) &&
    (x.language === undefined || isLanguage(x.language)) &&
    isObj(x.modules) &&
    isBool(x.modules.debts) &&
    isBool(x.modules.investments) &&
    (['work', 'tasks', 'planner', 'goals', 'fitness', 'wishlist', 'orbit', 'trail'] as const).every(
      k => (x.modules as Obj)[k] === undefined || isBool((x.modules as Obj)[k]),
    ) &&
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
    (x.goals === undefined || all(x.goals, isGoal)) &&
    (x.sales === undefined || all(x.sales, isSale)) &&
    (x.holidays === undefined || all(x.holidays, isDate)) &&
    (x.weights === undefined || all(x.weights, w => isObj(w) && isDate(w.date) && validKg(w.kg as number))) &&
    (x.weightGoal === undefined || validKg(x.weightGoal as number)) &&
    (x.wishlist === undefined || all(x.wishlist, isWish)) &&
    (x.ignoredRepeats === undefined || all(x.ignoredRepeats, isStr)) &&
    (x.orbit === undefined || isOrbit(x.orbit)) &&
    (x.split === undefined || isBook(x.split)) &&
    (x.timezone === undefined || isTimeZone(x.timezone)) &&
    (x.emailReminders === undefined || x.emailReminders === false) &&
    (x.setup === undefined || isOneOf(x.setup, ['new', 'again'])) &&
    (x.lock === undefined || isLock(x.lock)) &&
    (x.growwPrices === undefined ||
      (isObj(x.growwPrices) &&
        Object.entries(x.growwPrices).every(
          ([k, v]) => k.startsWith('groww-') && isObj(v) && validMoney(v.price as number) && isDate(v.date),
        )))
  )
}

// Money entered by the user must be a whole, positive number of paise/cents.
export const validMoney = (n: number) => Number.isSafeInteger(n) && n > 0

// Pure. Nothing stored starts empty; anything unreadable or from another version also starts empty and is
// reported as recovered, so the caller can keep a copy of the raw text.
export function readState(raw: string | null): { state: OrbyState; recovered: boolean } {
  if (raw === null) return { state: emptyState(), recovered: false }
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
  return { state: emptyState(), recovered: true }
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

// A full backup file (Settings › Your data): the whole state as saved, labelled so any other JSON is refused.
const BACKUP_FORMAT = 'orby-backup'
export const BACKUP_MAX_BYTES = 10_000_000
export function backupFile(state: OrbyState, now: Date): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: now.toISOString(), state })
}
// The state in a backup file, after the same checks as data read from the device; null for anything else.
export function readBackup(text: string): OrbyState | null {
  try {
    const file: unknown = JSON.parse(text)
    if (typeof file !== 'object' || file === null || (file as { format?: unknown }).format !== BACKUP_FORMAT) return null
    const inner = (file as { state?: unknown }).state
    if (typeof inner !== 'object' || inner === null) return null
    const read = readState(JSON.stringify(inner))
    return read.recovered ? null : read.state
  } catch {
    return null
  }
}
