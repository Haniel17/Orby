// Splitting costs with friends: who paid, who shared, and what is still owed between the person and each friend.
// Money is whole paise. A friend's balance is positive when they owe the person, negative when the person owes them.

export const ME = 'me'
export const SPLIT_NAME_MAX = 40
export const SPLIT_TITLE_MAX = 60

export interface Friend {
  id: string
  name: string
  upi?: string // their UPI ID, for paying them back
}
export interface SplitBill {
  id: string
  date: string // YYYY-MM-DD
  title: string
  amount: number // paise, the whole bill
  paidBy: string // ME or a friend's id
  shares: Record<string, number> // ME or friend id -> paise; adds up to amount
}
export interface Settlement {
  id: string
  date: string // YYYY-MM-DD
  friendId: string
  amount: number // paise
  dir: 'in' | 'out' // in: they paid the person back; out: the person paid them
}
export interface SplitBook {
  myUpi?: string
  friends: Friend[]
  bills: SplitBill[]
  settlements: Settlement[]
}
export const emptyBook = (): SplitBook => ({ friends: [], bills: [], settlements: [] })

// name@handle, as UPI apps show it: 2 to 256 letters, digits, dots, dashes or underscores, then the bank's handle.
export const isUpi = (text: string) => /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,63}$/i.test(text.trim())

// Equal parts; the paise that do not divide go one each to the first people, so the parts always add up.
export function equalShares(amount: number, people: string[]): Record<string, number> {
  const base = Math.floor(amount / people.length)
  const extra = amount - base * people.length
  return Object.fromEntries(people.map((p, i) => [p, base + (i < extra ? 1 : 0)]))
}

// Only what is between the person and each friend: when a friend paid, the person owes them the person's share; when
// the person paid, each friend owes their own share. What friends owe one another is theirs to settle.
export function balances(book: SplitBook): Record<string, number> {
  const owed: Record<string, number> = Object.fromEntries(book.friends.map(f => [f.id, 0]))
  const add = (id: string, paise: number) => (owed[id] = (owed[id] ?? 0) + paise)
  for (const b of book.bills) {
    if (b.paidBy === ME) {
      for (const [id, share] of Object.entries(b.shares)) if (id !== ME) add(id, share)
    } else add(b.paidBy, -(b.shares[ME] ?? 0))
  }
  for (const s of book.settlements) add(s.friendId, s.dir === 'in' ? -s.amount : s.amount)
  return owed
}

export const totals = (book: SplitBook) => {
  const all = Object.values(balances(book))
  return { owedToMe: all.filter(v => v > 0).reduce((a, b) => a + b, 0), iOwe: all.filter(v => v < 0).reduce((a, b) => a - b, 0) }
}

export interface BillInput {
  title: string
  amount: number
  date: string
  paidBy: string
  people: string[] // who shares it, ME included or not
}

export function checkBill(i: BillInput, book: SplitBook, today: string): string | null {
  const known = new Set([ME, ...book.friends.map(f => f.id)])
  if (!i.title.trim()) return 'Say what it was for, like "Goa trip".'
  if (i.title.trim().length > SPLIT_TITLE_MAX) return `Keep it to ${SPLIT_TITLE_MAX} characters.`
  if (!Number.isSafeInteger(i.amount) || i.amount <= 0) return 'Enter what it cost.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date) || i.date > today) return 'Pick a date, today or earlier.'
  if (!known.has(i.paidBy)) return 'Pick who paid.'
  if (i.people.length === 0 || i.people.some(p => !known.has(p))) return 'Pick who it is split between.'
  if (new Set(i.people).size !== i.people.length) return 'Pick each person once.'
  if (i.people.length === 1 && i.people[0] === i.paidBy) return 'Split it with someone other than who paid.'
  if (i.paidBy !== ME && !i.people.includes(ME)) return 'Include yourself, or it is not between you and them.'
  if (i.amount < i.people.length) return 'That is too little to split between so many.'
  return null
}

export const toBill = (id: string, i: BillInput): SplitBill => ({
  id,
  date: i.date,
  title: i.title.trim(),
  amount: i.amount,
  paidBy: i.paidBy,
  shares: equalShares(i.amount, i.people),
})

export function checkFriend(name: string, upi: string, book: SplitBook, exceptId?: string): string | null {
  const n = name.trim()
  if (!n) return 'Add their name.'
  if (n.length > SPLIT_NAME_MAX) return `Keep it to ${SPLIT_NAME_MAX} characters.`
  if (book.friends.some(f => f.id !== exceptId && f.name.toLowerCase() === n.toLowerCase()))
    return 'You already have a friend by that name.'
  if (upi.trim() && !isUpi(upi)) return 'A UPI ID looks like name@okbank.'
  return null
}

// Opens the phone's UPI apps (Google Pay, PhonePe, Paytm, BHIM) with the payee and amount filled in; nothing is paid
// until the person confirms there.
export function upiLink(vpa: string, name: string, paise: number, note: string): string {
  const q = new URLSearchParams({ pa: vpa.trim(), pn: name.trim(), am: (paise / 100).toFixed(2), cu: 'INR', tn: note.slice(0, 50) })
  // Some UPI apps only read the payee ID with a plain @.
  return `upi://pay?${q.toString().replace(/\+/g, '%20').replace(/%40/g, '@')}`
}
