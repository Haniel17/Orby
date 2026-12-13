import { BANKS, bankByCode } from './banks'
import type { Account } from './types'

export const NICKNAME_MAX = 30

export type AccountInput = {
  kind: 'bank' | 'cash'
  bank?: string // IFSC prefix, banks only
  nickname: string
  last4?: string // only the last four digits; a full card or account number is never stored
  openingBalance: number // paise, may be 0
}

export type AccountError = { field: 'bank' | 'nickname' | 'last4' | 'openingBalance'; message: string }

// The first problem with the input, or null when it can be saved.
export function checkAccountInput(i: AccountInput): AccountError | null {
  if (i.kind === 'bank' && !bankByCode(i.bank)) return { field: 'bank', message: 'Choose your bank.' }
  const nickname = i.nickname.trim()
  if (nickname === '') return { field: 'nickname', message: 'Give it a name you will recognise, like "Salary".' }
  if (nickname.length > NICKNAME_MAX) return { field: 'nickname', message: `Keep it to ${NICKNAME_MAX} characters.` }
  if (i.kind === 'bank' && i.last4 !== undefined && i.last4 !== '' && !/^\d{4}$/.test(i.last4))
    return { field: 'last4', message: 'Enter exactly the last 4 digits.' }
  if (!Number.isSafeInteger(i.openingBalance) || i.openingBalance < 0)
    return { field: 'openingBalance', message: 'Enter the balance as a positive amount, or 0.' }
  return null
}

// For bank accounts saved before banks existed: the bank whose name starts with the account name's first word
// ("HDFC savings" is HDFC Bank), or none when no single bank matches.
export function guessBank(a: Account): string | undefined {
  if (a.bank || a.kind !== 'bank') return a.bank
  const word = a.name.trim().split(/\s+/)[0]?.toLowerCase()
  if (!word || word === 'bank') return undefined
  const hits = BANKS.filter(b => b.name.split(/\s+/)[0].toLowerCase() === word)
  return hits.length === 1 ? hits[0].code : undefined
}

export function toAccount(id: string, i: AccountInput): Account {
  const bank = i.kind === 'bank' ? bankByCode(i.bank) : undefined
  return {
    id,
    kind: i.kind,
    name: bank?.name ?? 'Cash',
    nickname: i.nickname.trim(),
    ...(bank ? { bank: bank.code } : {}),
    ...(bank && i.last4 ? { last4: i.last4 } : {}),
    openingBalance: i.openingBalance,
  }
}
