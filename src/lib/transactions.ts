import { bankByCode } from './banks'
import { CATEGORY_LABEL } from './categories'
import type { Account, Transaction } from './types'

// Typed text matches the note, the category, either account (nickname, bank, last 4) or the amount in rupees.
// Digits match the start of the amount, so "45" finds ₹450 and ₹4,500; "₹1,200.50" is read as 1200.50.
export function txnMatches(t: Transaction, query: string, accounts: Account[]): boolean {
  const q = query.trim().toLowerCase()
  if (q === '') return true
  const label = t.type === 'transfer' ? 'transfer' : CATEGORY_LABEL[t.category].toLowerCase()
  if ((t.note ?? '').toLowerCase().includes(q) || label.includes(q)) return true
  for (const id of [t.accountId, t.toAccountId]) {
    const a = accounts.find(x => x.id === id)
    if (!a) continue
    const bank = bankByCode(a.bank)?.name ?? ''
    if ([a.nickname, a.name, bank, a.last4 ?? ''].some(s => s.toLowerCase().includes(q))) return true
  }
  const digits = q.replace(/[₹,\s]/g, '')
  return /^\d+(\.\d{0,2})?$/.test(digits) && (t.amount / 100).toFixed(2).startsWith(digits)
}

// Quoted when it holds a comma, quote or line break.
const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
// Typed text with a leading =, +, - or @ gets a ' so a spreadsheet never runs it as a formula. Not for amounts.
const text = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v)

// Every transaction, oldest first, as CSV with a header row. Amounts are rupees with two decimals; spending is
// negative so a spreadsheet sum gives the net. Only nicknames and last 4 digits are written, never more.
export function transactionsCsv(txns: Transaction[], accounts: Account[]): string {
  const nick = (id?: string) => {
    const a = accounts.find(x => x.id === id)
    return a ? `${a.nickname}${a.last4 ? ` ••${a.last4}` : ''}` : ''
  }
  const rows = [...txns]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(t => [
      t.date,
      t.type,
      t.type === 'transfer' ? 'Transfer' : CATEGORY_LABEL[t.category],
      ((t.type === 'expense' ? -t.amount : t.amount) / 100).toFixed(2),
      text(nick(t.accountId)),
      text(nick(t.toAccountId)),
      text(t.note ?? ''),
      t.litres === undefined ? '' : String(t.litres),
    ])
  const header = ['Date', 'Type', 'Category', 'Amount (INR)', 'Account', 'To account', 'Note', 'Litres']
  return [header, ...rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'
}
