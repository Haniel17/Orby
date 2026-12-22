// Reading a bank statement exported as CSV, entirely on the device: the file is never sent anywhere, only the rows
// the person chooses to import are saved, and long numbers in descriptions are cut to their last 4 digits.
import type { Category, Transaction } from './types'

export interface StatementRow {
  date: string // YYYY-MM-DD
  amount: number // positive paise
  type: 'expense' | 'income'
  category: Category
  note: string
}
export type StatementResult = { ok: true; rows: StatementRow[]; skipped: number } | { ok: false; error: string }

export const IMPORT_MAX = 2000
export const NOTE_MAX = 80

// RFC 4180: commas, quoted fields with "" for a quote, CRLF or LF line ends. Semicolon or tab files work too.
export function parseCsv(text: string): string[][] {
  const head = text.slice(0, 2000)
  const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0]
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === sep) {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.map(r => r.map(f => f.trim())).filter(r => r.some(f => f !== ''))
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// Indian statements write the day first: 05/11/2026, 05-11-26, 05-Nov-2026, 05 Nov 2026; ISO 2026-11-05 also reads.
export function parseDate(text: string): string | null {
  const t = text
    .trim()
    .toLowerCase()
    .split(/[ t]\d{1,2}:\d{2}/)[0]
    .trim()
  let y: number, m: number, d: number
  let x = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
  if (x) [y, m, d] = [+x[1], +x[2], +x[3]]
  else if ((x = t.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/))) [d, m, y] = [+x[1], +x[2], +x[3]]
  else if ((x = t.match(/^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/., ]+(\d{2}|\d{4})$/))) [d, m, y] = [+x[1], MONTHS.indexOf(x[2]) + 1, +x[3]]
  else return null
  if (y < 100) y += 2000
  const date = new Date(Date.UTC(y, m - 1, d))
  if (m < 1 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return date.toISOString().slice(0, 10)
}

// The first real date in a message or on a receipt, not after today: 05-11-26, 05Nov26, 5 Nov 2026, 2026-11-05.
export function findDate(text: string, today: string): string | null {
  for (const [hit] of text.matchAll(
    /(?<!\d)(?:\d{4}-\d{2}-\d{2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[-/. ]?[a-z]{3,9}[-/., ]*\d{2,4})(?!\d)/gi,
  )) {
    const day = parseDate(hit.replace(/^(\d{1,2})([a-z]+)/i, '$1 $2').replace(/([a-z])(\d+)$/i, '$1 $2'))
    if (day && day <= today) return day
  }
  return null
}

// "1,23,456.70", "₹ 500", "(250.00)", "250.00 Dr" -> paise, or null when it is not a number. The sign is read elsewhere.
export function parseAmount(text: string): number | null {
  const t = text.replace(/inr|rs\.?|cr|dr|[₹,\s()+-]/gi, '')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const paise = Math.round(Number(t) * 100)
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null
}

// Account, card and reference numbers become their last 4 digits; the rest of the description stays readable.
export const maskNumbers = (text: string) =>
  text
    // A run of 8+ digits or mask marks (XXXX, ****), spaced or dashed, ending in 4 digits: 412345XXXXXX9876, 4123 45XX XXXX 9876.
    .replace(/(?<![A-Za-z\d])[\dxX*][\dxX*\s-]{3,}\d{4}\b/g, run => (run.replace(/[^\dxX*]/g, '').length >= 8 ? `••${run.slice(-4)}` : run))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NOTE_MAX)

const SALARY = /salary|sal cr|payroll/
const RULES: [Category, RegExp][] = [
  ['petrol', /petrol|fuel|hpcl|bpcl|iocl|indian ?oil|hindustan petroleum|bharat petroleum/],
  [
    'subscriptions',
    /netflix|spotify|prime video|amazon prime|hotstar|jiocinema|youtube|apple\.com|icloud|google ?play|sonyliv|zee5|gym|cult\.?fit/,
  ],
  ['food', /swiggy|zomato|blinkit|zepto|instamart|bigbasket|domino|mcdonald|kfc|starbucks|restaurant|cafe|bakery/],
  ['going-out', /bookmyshow|pvr|inox|cinepolis|insider|\bpub\b|\bbar\b/],
  ['travel', /uber|\bola\b|rapido|irctc|makemytrip|goibibo|indigo|air ?india|akasa|redbus|metro|fastag|cleartrip|ixigo/],
  ['rent', /\brent\b|nobroker|landlord/],
  ['shopping', /amazon|flipkart|myntra|ajio|meesho|nykaa|tata ?cliq|croma|reliance digital|decathlon|ikea|lenskart/],
]

// A first guess from the description; the person can change any of them before importing.
export function guessCategory(text: string, type: 'expense' | 'income'): Category {
  const t = text.toLowerCase()
  if (type === 'income') return SALARY.test(t) ? 'salary' : 'extra-income'
  return RULES.find(([, re]) => re.test(t))?.[0] ?? 'other'
}

const pick = (header: string[], ...names: RegExp[]) => {
  for (const re of names) {
    const i = header.findIndex(h => re.test(h))
    if (i >= 0) return i
  }
  return -1
}

// Money in or out for a single Amount column: a Dr/Cr column or suffix decides, else a minus or brackets mean out.
function direction(raw: string, flag: string | undefined): 'expense' | 'income' {
  const f = (flag ?? '').toLowerCase()
  if (flag !== undefined) return /^c|cr|credit|deposit/.test(f) ? 'income' : 'expense'
  if (/cr\.?$/i.test(raw)) return 'income'
  if (/dr\.?$/i.test(raw) || /^-|^\(/.test(raw)) return 'expense'
  return /^\+/.test(raw) ? 'income' : 'expense'
}

// Statements open with the bank's name and the account's details; the table starts at the first row naming a date
// column and an amount column. Rows that do not read (opening balance lines, totals) are counted as skipped.
export function readStatement(text: string, today: string): StatementResult {
  const rows = parseCsv(text)
  const at = rows.findIndex(r => {
    const h = r.map(c => c.toLowerCase())
    return pick(h, /date/) >= 0 && pick(h, /amount|debit|withdrawal|credit|deposit/) >= 0
  })
  if (at < 0)
    return { ok: false, error: "Couldn't find the table in this file. It needs a Date column and an Amount, Debit or Credit column." }
  const h = rows[at].map(c => c.toLowerCase())
  const date = pick(h, /^(txn |tran |transaction )?date/, /date/)
  const desc = pick(h, /narration|description|particulars|details|remarks|merchant|payee/)
  const debit = pick(h, /debit|withdrawal|paid out/)
  const credit = pick(h, /credit|deposit|paid in/)
  const amount = pick(h, /^(txn |transaction )?amount/, /amount/)
  const flag = pick(h, /^(dr ?\/ ?cr|cr ?\/ ?dr|dr\/cr indicator|type|debit\/credit)$/)
  const split = debit >= 0 && credit >= 0 && debit !== credit
  if (!split && amount < 0) return { ok: false, error: "Couldn't tell money in from money out in this file." }

  const found: StatementRow[] = []
  let skipped = 0
  for (const r of rows.slice(at + 1)) {
    const day = parseDate(r[date] ?? '')
    let paise: number | null = null
    let type: 'expense' | 'income' = 'expense'
    if (split) {
      const out = parseAmount(r[debit] ?? '')
      const into = parseAmount(r[credit] ?? '')
      if (out) paise = out
      else if (into) {
        paise = into
        type = 'income'
      }
    } else {
      const raw = (r[amount] ?? '').trim()
      paise = parseAmount(raw)
      type = direction(raw, flag >= 0 ? r[flag] : undefined)
    }
    if (!day || !paise || day > today) {
      skipped++
      continue
    }
    const note = maskNumbers(desc >= 0 ? (r[desc] ?? '') : '')
    found.push({ date: day, amount: paise, type, category: guessCategory(note, type), note })
    if (found.length >= IMPORT_MAX) break
  }
  if (found.length === 0) return { ok: false, error: 'No transactions could be read from this file.' }
  return { ok: true, rows: found, skipped }
}

// Already in Orby: the same account, day, amount and direction. Those start unticked so nothing is counted twice.
export const isDuplicate = (row: StatementRow, accountId: string, txns: Transaction[]) =>
  txns.some(t => t.accountId === accountId && t.date === row.date && t.amount === row.amount && t.type === row.type && !t.reversed)
