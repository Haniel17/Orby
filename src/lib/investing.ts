import type { FixedDeposit, Holding } from './types'

const DAY_MS = 86_400_000
const NAME_MAX = 60
const BANK_MAX = 40
const QTY_MAX = 1e9
// Exchange tickers and fund codes: letters, digits and a few joiners, as typed on a contract note.
const SYMBOL = /^[A-Z0-9][A-Z0-9.&-]{0,19}$/
const KINDS: Holding['kind'][] = ['in-stock', 'us-stock', 'mutual-fund']

// One purchase as entered. Price is per share or unit in the holding's own currency: paise, or cents for US stocks.
export interface PurchaseInput {
  kind: Holding['kind']
  symbol: string
  name: string
  quantity: number
  price: number
  date: string // YYYY-MM-DD
}

export interface FdInput {
  bank: string
  principal: number // paise
  ratePct: number
  startDate: string
  maturityDate: string
}

const isDate = (x: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const [y, m, d] = x.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}
const isoOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const dayMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
// Fund units go to four decimals, as statements show them.
const roundQty = (q: number) => Math.round(q * 10_000) / 10_000

export const normalSymbol = (s: string) => s.trim().toUpperCase()

// The first problem with a purchase, or null when it can be stored.
export function checkPurchase(i: PurchaseInput, today: string): string | null {
  if (!KINDS.includes(i.kind)) return 'Pick what you bought.'
  if (!SYMBOL.test(normalSymbol(i.symbol))) return 'Enter the symbol, like INFY or AAPL.'
  if (i.name.trim().length > NAME_MAX) return `Keep the name under ${NAME_MAX} characters.`
  if (!Number.isFinite(i.quantity) || i.quantity <= 0 || i.quantity > QTY_MAX || roundQty(i.quantity) <= 0)
    return 'Enter how many you bought.'
  if (i.kind !== 'mutual-fund' && !Number.isInteger(i.quantity)) return 'Shares come in whole numbers.'
  if (!Number.isSafeInteger(i.price) || i.price <= 0) return 'Enter the price you paid for each.'
  if (!isDate(i.date) || i.date > today) return 'Pick the day you bought them, today or earlier.'
  return null
}

// The holding a purchase adds to: the same kind and symbol.
export function matchingHolding(holdings: Holding[], kind: Holding['kind'], symbol: string): Holding | undefined {
  const s = normalSymbol(symbol)
  return holdings.find(h => h.kind === kind && normalSymbol(h.symbol) === s)
}

// Adds a checked purchase. Buying more of a holding raises its quantity and averages the buy price; the value
// history from the purchase day on is scaled to the new quantity, so the chart still ends at the holding's value.
// A new symbol starts with its purchase price as the latest price, from the purchase day.
export function applyPurchase(holdings: Holding[], i: PurchaseInput, id: string): Holding[] {
  const symbol = normalSymbol(i.symbol)
  const name = i.name.trim() || symbol
  const quantity = roundQty(i.quantity)
  const existing = matchingHolding(holdings, i.kind, symbol)
  if (!existing) {
    return [...holdings, { id, kind: i.kind, symbol, name, quantity, buyPrice: i.price, price: i.price, priceDate: i.date, history: [] }]
  }

  const total = roundQty(existing.quantity + quantity)
  const buyPrice = Math.round((existing.quantity * existing.buyPrice + quantity * i.price) / total)
  let { price, priceDate, history } = existing

  if (i.date > existing.priceDate) {
    // Bought after the last known price: the purchase price is the newest price, and the days between hold the old value.
    const gap = Math.round((dayMs(i.date) - dayMs(existing.priceDate)) / DAY_MS)
    const last = history.at(-1) ?? Math.round(existing.quantity * existing.price)
    // With no history yet, the old price date's own value comes first so the holding still starts on that day.
    const before = history.length > 0 ? history : [last]
    history = [...before, ...Array<number>(Math.max(0, gap - 1)).fill(last), Math.round(total * i.price)]
    price = i.price
    priceDate = i.date
  } else {
    const n = history.length
    const end = dayMs(existing.priceDate)
    const scale = existing.quantity > 0 ? total / existing.quantity : 1
    history = history.map((v, k) => (isoOf(end - (n - 1 - k) * DAY_MS) >= i.date ? Math.round(v * scale) : v))
    if (n > 0) history[n - 1] = Math.round(total * price)
  }

  return holdings.map(h => (h.id === existing.id ? { ...h, quantity: total, buyPrice, price, priceDate, history } : h))
}

// The first problem with a fixed deposit, or null when it can be stored.
export function checkFd(i: FdInput, today: string): string | null {
  const bank = i.bank.trim()
  if (bank === '' || bank.length > BANK_MAX) return `Enter the bank, up to ${BANK_MAX} characters.`
  if (!Number.isSafeInteger(i.principal) || i.principal <= 0) return 'Enter the amount you deposited.'
  if (!Number.isFinite(i.ratePct) || i.ratePct <= 0 || i.ratePct > 20) return 'Enter the yearly rate, like 7.1.'
  if (!isDate(i.startDate) || i.startDate > today) return 'Pick the start date, today or earlier.'
  if (!isDate(i.maturityDate) || i.maturityDate <= i.startDate) return 'The maturity date comes after the start date.'
  return null
}

export function toFd(id: string, i: FdInput): FixedDeposit {
  return {
    id,
    bank: i.bank.trim(),
    principal: i.principal,
    ratePct: Math.round(i.ratePct * 100) / 100,
    startDate: i.startDate,
    maturityDate: i.maturityDate,
  }
}

// A newer price for one holding, typed in by hand: per share or unit, in the holding's own currency (paise, or cents
// for US stocks). The value history gains the new day, with the days between holding the last known value; a price
// for an older day than the last one is ignored, and a second price on the same day replaces the first.
export function updatePrice(h: Holding, price: number, date: string): Holding {
  if (!Number.isSafeInteger(price) || price <= 0 || !isDate(date) || date < h.priceDate) return h
  const last = h.history.at(-1) ?? Math.round(h.quantity * h.price)
  const before = h.history.length > 0 ? h.history : [last]
  const value = Math.round(h.quantity * price)
  const gap = Math.round((dayMs(date) - dayMs(h.priceDate)) / DAY_MS)
  const history = gap === 0 ? [...before.slice(0, -1), value] : [...before, ...Array<number>(gap - 1).fill(last), value]
  return { ...h, price, priceDate: date, history }
}
