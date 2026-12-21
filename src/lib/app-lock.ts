// App lock: a PIN, and Face ID or a fingerprint where the device has one, asked for before Orby shows anything.
// The PIN is saved with the account (state.lock), so every device and browser asks for it; Face ID is per device
// (LOCK_CRED_KEY), since the credential only exists on the phone that made it. It is a privacy screen in front of
// data already loaded, not a second password: the account itself is protected by signing in. Only a salted PBKDF2
// hash of the PIN is kept, never the PIN.
import { platformAuthenticatorIsAvailable, startAuthentication, startRegistration } from '@simplewebauthn/browser'

import { LOCK_CRED_KEY, LOCK_KEY } from './saved-state'

export { LOCK_CRED_KEY, LOCK_KEY }
export const AFTER_CHOICES = [0, 60, 300] as const // seconds away before it locks again
export const MAX_TRIES = 5
export const WAIT_MS = 30_000

export interface LockSettings {
  v: 1
  salt: string // base64
  hash: string // base64
  len: number // digits in the PIN, so the pad checks as soon as the last one is typed
  cred?: string // the Face ID / fingerprint credential's id (base64url)
  after: number // seconds
}

export const isPin = (pin: string) => /^\d{4,6}$/.test(pin)
// Away long enough to lock again: hidden for `after` seconds or more (0 locks on every return).
export const lockDue = (hiddenAt: number | null, now: number, after: number) => hiddenAt !== null && now - hiddenAt >= after * 1000

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const unb64 = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0))
const b64url = (bytes: Uint8Array) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))

export async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: 150_000 }, key, 256)
  return b64(new Uint8Array(bits))
}

export async function makeLock(pin: string, after: number): Promise<LockSettings> {
  const salt = b64(random(16))
  return { v: 1, salt, hash: await hashPin(pin, salt), len: pin.length, after }
}

export async function pinMatches(pin: string, s: LockSettings): Promise<boolean> {
  const h = await hashPin(pin, s.salt)
  // Same work whatever the first wrong character.
  let diff = h.length ^ s.hash.length
  for (let i = 0; i < Math.min(h.length, s.hash.length); i++) diff |= h.charCodeAt(i) ^ s.hash.charCodeAt(i)
  return diff === 0
}

// The lock as it was kept before it moved into the account: on the device it was made on. Read once to move it.
export function readLock(): (LockSettings & { moved?: true }) | null {
  try {
    const s = JSON.parse(localStorage.getItem(LOCK_KEY) ?? 'null')
    return s && s.v === 1 && typeof s.salt === 'string' && typeof s.hash === 'string' && Number.isInteger(s.len) ? s : null
  } catch {
    return null
  }
}

export const canUseBiometrics = () => platformAuthenticatorIsAvailable().catch(() => false)

// A credential that only this device's Face ID, fingerprint or screen lock can use. Its sole job here is to prove the
// owner is holding the phone, so nothing is sent to a server.
export async function addBiometrics(): Promise<string> {
  const r = await startRegistration({
    optionsJSON: {
      challenge: b64url(random(32)),
      rp: { name: 'Orby', id: location.hostname },
      user: { id: b64url(random(16)), name: 'Orby app lock', displayName: 'Orby app lock' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
      attestation: 'none',
    },
  })
  return r.id
}

export async function checkBiometrics(cred: string): Promise<boolean> {
  try {
    await startAuthentication({
      optionsJSON: {
        challenge: b64url(random(32)),
        rpId: location.hostname,
        allowCredentials: [{ id: cred, type: 'public-key', transports: ['internal', 'hybrid'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return true
  } catch {
    return false
  }
}
