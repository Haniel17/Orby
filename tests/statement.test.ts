import { describe, expect, it } from 'vitest'
import { guessCategory, isDuplicate, maskNumbers, parseAmount, parseCsv, parseDate, readStatement } from '@/lib/statement'

describe('parseCsv', () => {
  it('reads quoted fields, doubled quotes, CRLF and semicolons', () => {
    expect(parseCsv('a,"b, c","say ""hi"""\r\n1,2,3\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ])
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })
})

describe('parseDate and parseAmount', () => {
  it('reads day-first dates in the forms banks use, and refuses impossible ones', () => {
    expect(['05/11/2026', '05-11-26', '5-Nov-2026', '05 Nov 2026', '2026-11-05', '05/11/2026 14:32'].map(parseDate)).toEqual(
      Array(6).fill('2026-11-05'),
    )
    expect(parseDate('31/02/2026')).toBeNull()
    expect(parseDate('Opening balance')).toBeNull()
  })
  it('reads Indian grouping, currency marks and Dr/Cr, and refuses words and zero', () => {
    expect(['1,23,456.70', '₹ 500', '(250.00)', '250.00 Dr', 'INR 12.5'].map(parseAmount)).toEqual([12345670, 50000, 25000, 25000, 1250])
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('0.00')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
  })
})

describe('maskNumbers and guessCategory', () => {
  it('cuts account and reference numbers to their last 4 digits', () => {
    expect(maskNumbers('UPI/412345678901/SWIGGY')).toBe('UPI/••8901/SWIGGY')
    expect(maskNumbers('NEFT XXXXXXXX1234 to 5021 0001 2345 6789')).toBe('NEFT ••1234 to ••6789')
    expect(maskNumbers('POS 412345XXXXXX9876 AMAZON')).toBe('POS ••9876 AMAZON')
    expect(maskNumbers('CARD 4123 45XX XXXX 9876')).not.toMatch(/4123|45/)
    expect(maskNumbers('Order 4521')).toBe('Order 4521')
  })
  it('guesses from the description, with salary and other income for money in', () => {
    expect(guessCategory('UPI/SWIGGY LTD', 'expense')).toBe('food')
    expect(guessCategory('HPCL petrol pump', 'expense')).toBe('petrol')
    expect(guessCategory('NETFLIX.COM', 'expense')).toBe('subscriptions')
    expect(guessCategory('Mystery shop', 'expense')).toBe('other')
    expect(guessCategory('SALARY NOV ACME', 'income')).toBe('salary')
    expect(guessCategory('Refund', 'income')).toBe('extra-income')
  })
})

describe('readStatement', () => {
  it('finds the table under the bank header, with debit and credit columns', () => {
    const csv = [
      'HDFC BANK Ltd',
      'Account No :,50100123456789',
      '',
      'Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance',
      '01/11/26,SALARY NOV ACME,,01/11/26,,"85,000.00","1,20,000.00"',
      '03/11/26,UPI-SWIGGY-412345678901,,03/11/26,450.50,,"1,19,549.50"',
      ',Closing balance,,,,,',
    ].join('\n')
    const r = readStatement(csv, '2026-12-13')
    expect(r).toEqual({
      ok: true,
      skipped: 1,
      rows: [
        { date: '2026-11-01', amount: 8500000, type: 'income', category: 'salary', note: 'SALARY NOV ACME' },
        { date: '2026-11-03', amount: 45050, type: 'expense', category: 'food', note: 'UPI-SWIGGY-••8901' },
      ],
    })
  })
  it('reads one amount column with a Dr/Cr column, and leaves out future dates', () => {
    const csv = 'Txn Date,Description,Amount,Dr/Cr\n05-Nov-2026,Uber trip,320,DR\n06-Nov-2026,Refund,99,CR\n05-Jan-2027,Later,10,DR'
    const r = readStatement(csv, '2026-12-13')
    expect(r.ok && r.rows.map(x => [x.type, x.category, x.amount])).toEqual([
      ['expense', 'travel', 32000],
      ['income', 'extra-income', 9900],
    ])
    expect(r.ok && r.skipped).toBe(1)
  })
  it('reads a signed amount column', () => {
    const r = readStatement('Date,Details,Amount\n2026-11-05,Zomato,-250.00\n2026-11-06,Cashback,+20', '2026-12-13')
    expect(r.ok && r.rows.map(x => x.type)).toEqual(['expense', 'income'])
  })
  it('explains what is missing when no table is found', () => {
    expect(readStatement('hello,world\n1,2', '2026-12-13')).toMatchObject({ ok: false })
    expect(readStatement('Date,Notes\n05/11/2026,x', '2026-12-13')).toMatchObject({ ok: false })
  })
})

describe('isDuplicate', () => {
  it('matches the same account, day, amount and direction', () => {
    const row = { date: '2026-11-03', amount: 45050, type: 'expense' as const, category: 'food' as const, note: '' }
    const txn = { id: 't', date: '2026-11-03', amount: 45050, type: 'expense' as const, accountId: 'a', category: 'other' as const }
    expect(isDuplicate(row, 'a', [txn])).toBe(true)
    expect(isDuplicate(row, 'b', [txn])).toBe(false)
    expect(isDuplicate(row, 'a', [{ ...txn, reversed: true }])).toBe(false)
  })
})
