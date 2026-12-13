import { createHmac } from 'node:crypto'

// Server only. The 6-digit code an authenticator app shows (RFC 6238: HMAC-SHA1, 30-second steps), made from the
// base32 key that Groww's TOTP QR code holds.

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32ToBytes(key: string): Buffer {
  const clean = key.toUpperCase().replace(/[\s=-]/g, '')
  let bits = ''
  for (const ch of clean) {
    const v = BASE32.indexOf(ch)
    if (v < 0) throw new Error('The TOTP key is not a valid base32 key.')
    bits += v.toString(2).padStart(5, '0')
  }
  const bytes: number[] = []
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(bytes)
}

export function totp(key: string, nowMs = Date.now(), digits = 6): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(nowMs / 1000 / 30)))
  const mac = createHmac('sha1', base32ToBytes(key)).update(counter).digest()
  const offset = mac[mac.length - 1] & 0x0f
  const code = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits
  return String(code).padStart(digits, '0')
}
