import { findDate, guessCategory, maskNumbers, parseAmount } from './statement'
import type { Category } from './types'

// What a receipt's text says, as a first fill for the Add expense form; the person checks it before saving.
export interface Receipt {
  amount?: number // paise
  date?: string
  note?: string
  category?: Category
}

// Best first. Sub-totals, taxes, item counts and savings also say "total" and are never the bill.
const TOTALS = [/grand\s*total|(net|total|bill)\s*(amount|amt|payable)|amount\s*(paid|payable|due)|to\s*pay/i, /\btotal\b/i]
const NOT_TOTAL = /sub\s*-?\s*total|total\s*(items?|qty|quantity|tax|gst|cgst|sgst|savings?|discount)|you\s*saved|round/i
const MONEY = /(?<![\d./-])\d[\d,]*(?:\.\d{2})?(?![\d/-])/g
const NOT_SHOP =
  /invoice|receipt|\bbill\b|\btax\b|gst|welcome|thank|\bdate\b|\btime\b|phone|\btel\b|\bmob|www\.|@|cash memo|original|duplicate/i

const lastAmount = (line: string) =>
  (line.match(MONEY) ?? [])
    .map(parseAmount)
    .filter((n): n is number => n !== null)
    .at(-1)

export function readReceipt(text: string, today: string): Receipt {
  const lines = text
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
  const out: Receipt = {}
  for (const re of TOTALS) {
    const at = lines.findLastIndex((l, i) => re.test(l) && !NOT_TOTAL.test(l) && (lastAmount(l) ?? lastAmount(lines[i + 1] ?? '')))
    if (at < 0) continue
    out.amount = lastAmount(lines[at]) ?? lastAmount(lines[at + 1])
    break
  }
  const date = findDate(text, today)
  if (date) out.date = date
  const shop = lines.slice(0, 6).find(l => (l.match(/[a-z]/gi)?.length ?? 0) >= 3 && !NOT_SHOP.test(l))
  if (shop) {
    out.note = maskNumbers(shop.replace(/^[^a-z0-9]+|[^a-z0-9.)]+$/gi, ''))
    out.category = guessCategory(shop, 'expense')
  }
  return out
}
