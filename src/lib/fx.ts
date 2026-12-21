// Dollars to rupees for the day, from the European Central Bank's reference rates (via Frankfurter, free, no key).
// Updated each working day around 16:00 CET; weekends and holidays keep the last one.
export const FX_URL = 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR'

export type UsdInr = { rate: number; date: string }

// Only a sensible rate and a real date get through, so a broken answer can never reprice everything.
export function readFx(body: unknown): UsdInr | null {
  if (typeof body !== 'object' || body === null) return null
  const { date, rates } = body as { date?: unknown; rates?: { INR?: unknown } }
  const rate = rates?.INR
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate < 40 || rate > 250) return null
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  return { rate, date }
}

// The newer of the saved rate and a fetched one (same date: the fetched one, in case it was corrected).
export const newerRate = (saved: UsdInr, fetched: UsdInr): boolean => fetched.date >= saved.date && fetched.rate !== saved.rate
