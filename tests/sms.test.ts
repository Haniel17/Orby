import { describe, expect, it } from 'vitest'
import { readReceipt } from '@/lib/receipt'
import { readMessage, readMessages } from '@/lib/sms'

const TODAY = '2026-11-10'
const read = (m: string) => readMessage(m, TODAY)

describe('bank messages', () => {
  it('reads the common Indian formats', () => {
    expect(read('Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo SWIGGY\nOn 05/11/26\nRef 631234567890\nNot You? Call 18002586161')).toEqual({
      date: '2026-11-05', amount: 25000, type: 'expense', category: 'food', note: 'SWIGGY', last4: '1234',
    }) // prettier-ignore
    expect(read('ICICI Bank Acct XX123 debited for Rs 1,250.50 on 05-Nov-26; UBER INDIA credited. UPI:631234567890. Call 18002662 for dispute.')).toMatchObject({ amount: 125050, type: 'expense', category: 'travel', note: 'UBER INDIA', last4: '123', date: '2026-11-05' }) // prettier-ignore
    expect(read('Dear UPI user A/C X4321 debited by 99.0 on date 05Nov26 trf to NETFLIX Refno 631234567890. If not u? call 1800111109. -SBI')).toMatchObject({ amount: 9900, type: 'expense', category: 'subscriptions', note: 'NETFLIX', last4: '4321', date: '2026-11-05' }) // prettier-ignore
    expect(read('Spent Rs.450 On HDFC Bank Card 9876 At AMAZON On 2026-11-05:12:33:11.Not You?')).toMatchObject({ amount: 45000, type: 'expense', category: 'shopping', note: 'AMAZON', last4: '9876', date: '2026-11-05' }) // prettier-ignore
    expect(read('Rs.85000.00 credited to a/c XXXXXX1234 on 31-10-26 by NEFT SALARY ACME. Avl Bal Rs.1,02,345.60')).toMatchObject({ amount: 8500000, type: 'income', category: 'salary', last4: '1234', date: '2026-10-31' }) // prettier-ignore
    expect(read('Received Rs.500.00 in your Kotak Bank AC X1234 from ravi@okaxis on 05-11-26.UPI Ref:631234567890.')).toMatchObject({ amount: 50000, type: 'income', note: 'ravi@okaxis', last4: '1234' }) // prettier-ignore
  })
  it('takes the payment, not the balance, and today when no date is given', () => {
    expect(read('Avl Bal Rs 9,000.00. Your a/c XX1234 is debited for Rs 40 at CAFE')).toMatchObject({ amount: 4000, date: TODAY })
  })
  it('leaves out codes, reminders, requests, failures and offers', () => {
    for (const m of [
      '123456 is the OTP for txn of Rs 500 at AMAZON on card ending 1234. Do not share it.',
      'Rs 499 will be debited from A/c XX1234 on 06-11-26 for NETFLIX mandate.',
      'RAVI has requested money: Rs 300 on UPI. Paid already? Ignore.',
      'Your payment of Rs 300 from A/c XX1234 has failed.',
      'Get Rs 500 credited on your first deposit!',
      'Hi, dinner at 8?',
    ])
      expect(read(m), m).toBeNull()
  })
  it('keeps no long number', () => {
    expect(read('Rs 100 debited from A/c XX1234 on 05-11-26 to 9876543210@ybl. UPI Ref 1')!.note).toBe('••3210@ybl')
  })
  it('reads several at once, split by blank lines or one to a line', () => {
    const a = 'Rs 10 debited from A/c XX1234 on 05-11-26 to SWIGGY'
    const b = 'Rs 20 credited to A/c XX9999 on 05-11-26 from RAVI'
    expect(readMessages(`${a}\n\n${b}\n\nhello`, TODAY)).toMatchObject({ ok: true, skipped: 1, rows: [{ amount: 1000 }, { amount: 2000 }] })
    expect(readMessages(`${a}\n${b}`, TODAY)).toMatchObject({ ok: true, rows: [{ last4: '1234' }, { last4: '9999' }] })
    expect(readMessages('  ', TODAY).ok).toBe(false)
  })
})

describe('receipts', () => {
  it('finds the bill, not the sub-total, tax or number of items', () => {
    const text =
      'TAX INVOICE\nTHIRD WAVE CAFE\nGSTIN 29ABCDE1234F1Z5\nDate: 05/11/2026 14:32\nLatte 1 240.00\nSub Total 480.00\nCGST 2.5% 12.00\nTotal Qty 2\nGrand Total ₹504.00\nCash 600.00'
    expect(readReceipt(text, TODAY)).toEqual({ amount: 50400, date: '2026-11-05', note: 'THIRD WAVE CAFE', category: 'food' })
  })
  it('reads a total on the next line, and leaves out what it cannot find', () => {
    expect(readReceipt('Big Mart\nTOTAL\n1,299.00', TODAY)).toMatchObject({ amount: 129900 })
    expect(readReceipt('~~', TODAY)).toEqual({})
  })
})
