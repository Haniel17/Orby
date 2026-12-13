import type { Holding } from './types'
import { totp } from './totp'

// Server only. Reads the owner's Groww holdings and live prices with Groww's official Trade API. Read-only on purpose:
// this file never calls an order endpoint. Keys come only from server settings (Vercel environment variables).

const API = 'https://api.groww.in/v1'
const HEADERS = { Accept: 'application/json', 'X-API-VERSION': '1.0' }

export interface GrowwConfig {
  apiKey: string
  totpKey: string
  ownerEmail: string
}

export function growwConfig(): GrowwConfig | null {
  const apiKey = process.env.GROWW_API_KEY?.trim()
  const totpKey = process.env.GROWW_TOTP_SECRET?.trim()
  const ownerEmail = process.env.GROWW_OWNER_EMAIL?.trim().toLowerCase()
  return apiKey && totpKey && ownerEmail ? { apiKey, totpKey, ownerEmail } : null
}

export class GrowwError extends Error {}

// Groww's access tokens end at 6:00 AM IST (00:30 UTC), and logins are limited to 150 a day, so one token is kept
// per server instance until a few minutes before then.
let cached: { token: string; until: number } | null = null

export function nextTokenExpiry(nowMs: number): number {
  const d = new Date(nowMs)
  const cut = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 30)
  return (cut > nowMs ? cut : cut + 86_400_000) - 5 * 60_000
}

// Groww's own words help the owner fix things (for example, approving the key for the day); anything that looks
// like a token is cut out first, and the text is kept short.
function growwMessage(body: unknown, fallback: string): string {
  const b = body as { error?: { message?: unknown }; message?: unknown } | null
  const raw = b?.error?.message ?? b?.message
  if (typeof raw !== 'string' || !raw.trim()) return fallback
  return raw.replace(/[A-Za-z0-9._-]{32,}/g, '…').slice(0, 200)
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

async function accessToken(c: GrowwConfig, fresh = false): Promise<string> {
  if (!fresh && cached && Date.now() < cached.until) return cached.token
  const res = await fetch(`${API}/token/api/access`, {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json', Authorization: `Bearer ${c.apiKey}` },
    body: JSON.stringify({ key_type: 'totp', totp: totp(c.totpKey) }),
    cache: 'no-store',
  })
  const body = (await readJson(res)) as { token?: unknown; payload?: { token?: unknown } } | null
  const token = body?.token ?? body?.payload?.token
  if (!res.ok || typeof token !== 'string') {
    logFailure('login', res.status, body)
    throw new GrowwError(growwMessage(body, `Groww refused the login (${res.status}).`))
  }
  cached = { token, until: nextTokenExpiry(Date.now()) }
  return token
}

// One GET with the cached token; a rejected token is replaced once, in case Groww ended it early.
async function growwGet(c: GrowwConfig, path: string): Promise<unknown> {
  for (const fresh of [false, true]) {
    const token = await accessToken(c, fresh)
    const res = await fetch(`${API}${path}`, { headers: { ...HEADERS, Authorization: `Bearer ${token}` }, cache: 'no-store' })
    const body = await readJson(res)
    if (res.status === 401 && !fresh) continue
    if (!res.ok) {
      logFailure(path.split('?')[0], res.status, body)
      throw new GrowwError(growwMessage(body, `Groww did not answer (${res.status}).`))
    }
    return body
  }
  throw new GrowwError('Groww did not accept the login.')
}

export interface GrowwRawHolding {
  isin: string
  trading_symbol: string
  quantity: number
  average_price: number
}

// Live prices for up to 50 symbols a call, as Groww allows. A symbol Groww has no price for is left out.
async function lastPrices(c: GrowwConfig, keys: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (let i = 0; i < keys.length; i += 50) {
    const q = new URLSearchParams({ segment: 'CASH', exchange_symbols: keys.slice(i, i + 50).join(',') })
    const body = (await growwGet(c, `/live-data/ltp?${q}`)) as { payload?: Record<string, unknown> } | null
    for (const [k, v] of Object.entries(body?.payload ?? {})) {
      const price = typeof v === 'number' ? v : (v as { ltp?: unknown } | null)?.ltp
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) out[k] = price
    }
  }
  return out
}

const paise = (rupees: number) => Math.round(rupees * 100)

// Pure: Groww's holdings and prices as Orby holdings. NSE prices are used first, then BSE; with neither, the
// average buy price stands in, so the holding still counts at cost instead of vanishing.
export function toHoldings(raw: GrowwRawHolding[], prices: Record<string, number>, today: string): Holding[] {
  return raw
    .filter(h => h.trading_symbol && Number.isFinite(h.quantity) && h.quantity > 0)
    .map(h => {
      const buy = paise(Number(h.average_price) || 0)
      const ltp = prices[`NSE_${h.trading_symbol}`] ?? prices[`BSE_${h.trading_symbol}`]
      return {
        id: `groww-${h.isin || h.trading_symbol}`,
        kind: 'in-stock' as const,
        symbol: h.trading_symbol,
        name: h.trading_symbol,
        quantity: h.quantity,
        buyPrice: buy,
        price: ltp ? paise(ltp) : buy,
        priceDate: today,
        history: [],
      }
    })
    .sort((a, b) => b.price * b.quantity - a.price * a.quantity)
}

const todayIST = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10)

export async function growwHoldings(c: GrowwConfig): Promise<Holding[]> {
  const body = (await growwGet(c, '/holdings/user')) as { payload?: { holdings?: GrowwRawHolding[] } } | null
  const raw = Array.isArray(body?.payload?.holdings) ? body.payload.holdings : []
  if (raw.length === 0) return []
  const nse = await lastPrices(
    c,
    raw.map(h => `NSE_${h.trading_symbol}`),
  )
  const missing = raw.filter(h => !(`NSE_${h.trading_symbol}` in nse)).map(h => `BSE_${h.trading_symbol}`)
  const bse = missing.length ? await lastPrices(c, missing).catch(() => ({})) : {}
  return toHoldings(raw, { ...nse, ...bse }, todayIST())
}

// For the server logs: which step failed, Groww's status, the shape of its answer and its own message.
// Never the keys or token: values are not logged, and long token-like strings are cut from the message.
function logFailure(step: string, status: number, body: unknown) {
  const keys = body && typeof body === 'object' ? Object.keys(body).join(',') : typeof body
  console.warn(`groww ${step} failed: status=${status} fields=${keys} message=${growwMessage(body, '-')}`)
}
