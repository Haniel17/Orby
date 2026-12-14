import { createHmac, timingSafeEqual } from 'node:crypto'

// Server only. The admin page (components/admin-screen.tsx) is for the app's owner alone: the account whose email is
// ADMIN_EMAIL (or GROWW_OWNER_EMAIL, the owner already named for Groww), and only after Face ID / Touch ID.

export function ownerEmail(): string | null {
  return (process.env.ADMIN_EMAIL ?? process.env.GROWW_OWNER_EMAIL)?.trim().toLowerCase() || null
}

export const isOwner = (email: string | null | undefined) => !!email && email.trim().toLowerCase() === ownerEmail()

// Short-lived signed values kept in httpOnly cookies: the challenge a biometric check must sign, and the unlock it
// earns: 'unlock' for the admin page, 'app' for the app lock (lib/passkey.ts). Each kind opens only its own door, so an
// app unlock (which a fresh password sign-in also earns) never opens the admin page. Signed with the auth secret, so
// they cannot be made or changed on the device.
type Token = { u: string; k: 'challenge' | 'unlock' | 'app'; c?: string; e: number }

function mac(body: string, secret: string) {
  return createHmac('sha256', secret).update(body).digest('base64url')
}

export function sign(t: Token, secret: string): string {
  const body = Buffer.from(JSON.stringify(t)).toString('base64url')
  return `${body}.${mac(body, secret)}`
}

export function verify(value: string | undefined, kind: Token['k'], userId: string, secret: string, now = Date.now()): Token | null {
  const [body, sig] = value?.split('.') ?? []
  if (!body || !sig) return null
  const want = Buffer.from(mac(body, secret))
  const got = Buffer.from(sig)
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null
  try {
    const t = JSON.parse(Buffer.from(body, 'base64url').toString()) as Token
    return t.k === kind && t.u === userId && t.e > now ? t : null
  } catch {
    return null
  }
}

// "Safari on iPhone" from a browser's user-agent text; enough to tell someone's devices apart, nothing more.
export function deviceName(ua: string | null | undefined): string {
  if (!ua) return 'Unknown device'
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /CrOS/.test(ua)
          ? 'Chromebook'
          : /Macintosh|Mac OS X/.test(ua)
            ? 'Mac'
            : /Windows/.test(ua)
              ? 'Windows'
              : /Linux/.test(ua)
                ? 'Linux'
                : 'Unknown device'
  const browser = /Edg(e|A|iOS)?\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /CriOS|Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : ''
  return browser ? `${browser} on ${os}` : os
}

const DAY = 86_400_000

export type Activity = 'Active' | 'Quiet' | 'Inactive'

export function activity(lastSeen: string | null, now = Date.now()): Activity {
  const ago = lastSeen ? now - Date.parse(lastSeen) : Infinity
  return ago <= 7 * DAY ? 'Active' : ago <= 30 * DAY ? 'Quiet' : 'Inactive'
}

// What the owner sees about a person: who they are, when and how they use Orby, and how much they have set up.
// Never their money: no amounts, notes, card digits, photos or IP addresses leave the server.
export interface AdminUser {
  id: string
  name: string
  email: string
  verified: boolean
  joined: string
  lastSeen: string | null
  activity: Activity
  signIn: string[]
  devices: string[]
  sessions: number
  setUp: boolean
  saves: number
  savedAt: string | null
  sizeKb: number
  theme: string
  modules: string[]
  counts: Record<'accounts' | 'transactions' | 'bills' | 'debts' | 'investments' | 'deposits' | 'goals' | 'tasks' | 'planner', number>
  trail: { played: number; solved: number }
}

const MODULE_LABEL: Record<string, string> = {
  debts: 'Debts',
  investments: 'Investments',
  work: 'Work schedule',
  tasks: 'Tasks',
  planner: 'Planner',
  goals: 'Savings goals',
}

const PROVIDER_LABEL: Record<string, string> = { credential: 'Email and password', google: 'Google', apple: 'Apple', github: 'GitHub' }

const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : null)
const n = (v: unknown) => Number(v ?? 0) || 0

// One row of the query in api/admin/route.ts, as the admin page shows it.
export function toAdminUser(r: Record<string, unknown>, now = Date.now()): AdminUser {
  const lastSeen = iso(r.lastSeen)
  const modules = (r.modules ?? {}) as Record<string, unknown>
  return {
    id: String(r.id),
    name: String(r.name ?? '').trim() || 'No name',
    email: String(r.email ?? ''),
    verified: r.emailVerified === true,
    joined: iso(r.createdAt)!,
    lastSeen,
    activity: activity(lastSeen, now),
    signIn: ((r.providers as string[] | null) ?? []).map(p => PROVIDER_LABEL[p] ?? p),
    devices: [...new Set(((r.agents as string[] | null) ?? []).map(deviceName))],
    sessions: n(r.sessions),
    setUp: r.revision != null,
    saves: n(r.revision),
    savedAt: iso(r.savedAt),
    sizeKb: Math.round(n(r.bytes) / 1024),
    theme: r.theme === 'light' || r.theme === 'dark' ? `${r.theme[0].toUpperCase()}${r.theme.slice(1)}` : 'Follows device',
    // Same rule as moduleOn in sample-data.ts: on unless turned off.
    modules:
      r.revision == null
        ? []
        : Object.keys(MODULE_LABEL)
            .filter(k => modules[k] !== false)
            .map(k => MODULE_LABEL[k]),
    counts: {
      accounts: n(r.accounts),
      transactions: n(r.txns),
      bills: n(r.commitments),
      debts: n(r.debts),
      investments: n(r.holdings),
      deposits: n(r.fds),
      goals: n(r.goals),
      tasks: n(r.tasks),
      planner: n(r.planner),
    },
    trail: { played: n(r.trailPlayed), solved: n(r.trailSolved) },
  }
}
