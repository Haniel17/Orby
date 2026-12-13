// Stock market hours, shown on Indian time. Each market keeps its own clock: NSE opens 9:15–15:30 in Kolkata, the US
// opens 9:30–16:00 in New York, so on Indian time the US session moves with American daylight saving (8 pm–2:30 am in
// their winter, 7 pm–1:30 am in their summer). Both trade Monday to Friday on their own calendar.
// shortcut: market holidays (Diwali, Thanksgiving…) are not known, so those days show as open; add a holiday list if wanted.

export type MarketId = 'nse' | 'us'
export type Market = { id: MarketId; name: string; short: string; zone: string; open: number; close: number }

export const IST = 'Asia/Kolkata'
export const MARKETS: Market[] = [
  { id: 'nse', name: 'Indian market', short: 'NSE', zone: IST, open: 9 * 60 + 15, close: 15 * 60 + 30 },
  { id: 'us', name: 'US market', short: 'US', zone: 'America/New_York', open: 9 * 60 + 30, close: 16 * 60 },
]

const DAY_MS = 86_400_000
const MIN_MS = 60_000

const partsFmt = new Map<string, Intl.DateTimeFormat>()
function parts(at: number, zone: string) {
  let f = partsFmt.get(zone)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      weekday: 'short',
    })
    partsFmt.set(zone, f)
  }
  const p = Object.fromEntries(f.formatToParts(at).map(x => [x.type, x.value]))
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, weekday: p.weekday }
}

// The instant when the wall clock in `zone` reads y-m-d at `minutes` past midnight.
function zoned(y: number, m: number, d: number, minutes: number, zone: string): number {
  const wall = Date.UTC(y, m - 1, d) + minutes * MIN_MS
  let t = wall
  for (let i = 0; i < 2; i++) {
    const p = parts(t, zone)
    t += wall - (Date.UTC(p.y, p.m - 1, p.d) + (p.h * 60 + p.min) * MIN_MS)
  }
  return t
}

export type Session = { market: MarketId; start: number; end: number }

// Every session that overlaps [from, to], in time order.
export function sessions(from: number, to: number): Session[] {
  const out: Session[] = []
  for (const mk of MARKETS)
    for (let t = from - DAY_MS; t <= to + DAY_MS; t += DAY_MS) {
      const p = parts(t, mk.zone)
      if (p.weekday === 'Sat' || p.weekday === 'Sun') continue
      const start = zoned(p.y, p.m, p.d, mk.open, mk.zone)
      const end = zoned(p.y, p.m, p.d, mk.close, mk.zone)
      if (end > from && start < to && !out.some(s => s.market === mk.id && s.start === start)) out.push({ market: mk.id, start, end })
    }
  return out.sort((a, b) => a.start - b.start)
}

// Midnight to midnight of today on Indian time (India has no daylight saving, so always 24 hours).
export function istDay(now: number): { start: number; end: number } {
  const p = parts(now, IST)
  const start = zoned(p.y, p.m, p.d, 0, IST)
  return { start, end: start + DAY_MS }
}

export type MarketStatus = { market: MarketId; open: boolean; at: number } // at: when it closes if open, else when it next opens

export function status(market: MarketId, now: number): MarketStatus {
  const s = sessions(now, now + 5 * DAY_MS).find(x => x.market === market && x.end > now)!
  return s.start <= now ? { market, open: true, at: s.end } : { market, open: false, at: s.start }
}

export function minutesOfDay(at: number): number {
  const p = parts(at, IST)
  return p.h * 60 + p.min
}

// "2h 5m", "45m", "2d 1h".
export function untilLabel(ms: number): string {
  const mins = Math.max(1, Math.round(ms / MIN_MS))
  const d = Math.floor(mins / 1440)
  const h = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  if (d) return h ? `${d}d ${h}h` : `${d}d`
  if (h) return m ? `${h}h ${m}m` : `${h}h`
  return `${m}m`
}

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true })
const weekdayFmt = new Intl.DateTimeFormat('en-IN', { timeZone: IST, weekday: 'short' })

export function timeLabel(at: number): string {
  return timeFmt.format(at).toLowerCase()
}

// Today's times alone; tomorrow's say so; later ones get their weekday.
export function whenLabel(at: number, now: number): string {
  const today = istDay(now)
  if (at < today.end) return timeLabel(at)
  if (at < today.end + DAY_MS) return `tomorrow ${timeLabel(at)}`
  return `${weekdayFmt.format(at)} ${timeLabel(at)}`
}
