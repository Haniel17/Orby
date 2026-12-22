import { findDate, guessCategory, IMPORT_MAX, maskNumbers, parseAmount, type StatementRow } from './statement'

// Reads bank and UPI messages pasted into Orby or shared to it (Android), entirely on the device. A web app cannot open
// the phone's messages itself. Only what the person ticks is saved: never the message, and never more than the last 4
// digits of an account.
export interface SmsRow extends StatementRow {
  last4?: string // the digits the bank showed, 3 or 4 of them
}
export type SmsResult = { ok: true; rows: SmsRow[]; skipped: number } | { ok: false; error: string }

const OUT = /\b(debited|spent|sent|paid|withdrawn|deducted|debit(?!\s*card)|purchase)\b/i
const IN = /\b(credited|received|deposited|refund(ed)?)\b/i
// Codes, reminders, requests and offers talk about money that has not moved.
const NOT_MOVED =
  /\botp\b|one.time password|will be (debited|credited|deducted)|\bis due\b|\bdue (on|date|by)\b|has requested|requested money|\b(failed|declined|unsuccessful|not processed)\b|\bapply now\b|pre-?approved|\bcashback (offer|upto|up to)\b/i
const AMOUNT = /(?:\brs\.?|\binr|₹)\s*([\d,]+(?:\.\d{1,2})?)/gi
const BARE = /\b(?:debited|credited)\s+(?:by|with|for)\s+([\d,]+(?:\.\d{1,2})?)/i // SBI writes no "Rs"
const ACCOUNT =
  /(?:\ba\/c|\bac|\bacct?|\baccount|\bcard)\b[\s.:-]*(?:(?:no|number|ending|with|in)\b[\s.:-]*)*[x*•.\d-]*?(\d{3,4})(?![\d.,]*\d)/i
const VIA = /\b(upi|imps|neft|rtgs|atm|wallet)\b/i

function payee(text: string, type: SmsRow['type']): string {
  const end = String.raw`(?=\s+on\b|\s+ref|\s+via\b|\s+upi\b|\s+avl|\s+not\b|\s+credited|\s+if\b|[.;,(](?:\s|$)|$)`
  const own = String.raw`(?!your\b|a\/c|ac\b|acct|account\b|vpa\s*$|\d+\s*$)`
  const tries =
    type === 'expense'
      ? [
          String.raw`;\s*(.{2,60}?)\s+credited`,
          String.raw`\bat\s+${own}(.{2,60}?)${end}`,
          String.raw`\b(?:trf\s+)?to\s+(?:vpa\s+)?${own}(.{2,60}?)${end}`,
        ]
      : [String.raw`\b(?:from|by)\s+(?:vpa\s+)?${own}(?!rs|inr|₹)(.{2,60}?)${end}`]
  for (const t of tries) {
    const hit = text.match(new RegExp(t, 'i'))?.[1]
    if (hit && /[a-z]/i.test(hit)) return hit
  }
  return ''
}

export function readMessage(message: string, today: string): SmsRow | null {
  const text = message.replace(/\s+/g, ' ').trim()
  if (NOT_MOVED.test(text)) return null
  const out = text.search(OUT)
  const into = text.search(IN)
  if (out < 0 && into < 0) return null
  // The first of the two is about this account: "Acct XX123 debited for Rs 250; SWIGGY credited".
  const type = into < 0 || (out >= 0 && out < into) ? 'expense' : 'income'
  const last4 = text.match(ACCOUNT)?.[1]
  if (!last4 && !VIA.test(text)) return null
  const said = [...text.matchAll(AMOUNT)].find(m => !/(bal(ance)?|limit|lmt)\W*(is|of|:)?\W*$/i.test(text.slice(0, m.index)))?.[1]
  const amount = parseAmount(said ?? text.match(BARE)?.[1] ?? '')
  if (!amount) return null
  const note = maskNumbers(payee(text, type))
  return {
    date: findDate(text, today) ?? today,
    amount,
    type,
    category: guessCategory(note || text, type),
    note,
    ...(last4 ? { last4 } : {}),
  }
}

// Several messages may come at once: apart by blank lines, or one to a line.
export function readMessages(text: string, today: string): SmsResult {
  const rows: SmsRow[] = []
  let skipped = 0
  for (const block of text.split(/\n\s*\n/)) {
    if (!block.trim()) continue
    const lines = block.split('\n').filter(l => l.trim())
    const each = lines.map(l => readMessage(l, today)).filter(r => r !== null)
    const found = each.length > 1 ? each : [readMessage(block, today)].filter(r => r !== null)
    if (each.length > 1) skipped += lines.length - each.length
    else if (found.length === 0) skipped++
    rows.push(...found)
  }
  if (rows.length === 0)
    return { ok: false, error: 'No payment found. Paste the whole message from your bank, with the amount and account in it.' }
  return { ok: true, rows: rows.slice(0, IMPORT_MAX), skipped }
}
