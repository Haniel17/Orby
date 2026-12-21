import { describe, expect, it } from 'vitest'
import { balances, checkBill, checkFriend, emptyBook, equalShares, isUpi, ME, toBill, totals, upiLink, type SplitBook } from '@/lib/split'

const book = (): SplitBook => ({
  ...emptyBook(),
  friends: [
    { id: 'a', name: 'Asha' },
    { id: 'b', name: 'Bilal', upi: 'bilal@okaxis' },
  ],
})
const today = '2026-12-13'

describe('equalShares', () => {
  it('splits evenly and gives the odd paise to the first people, so the parts add up', () => {
    expect(equalShares(1000, [ME, 'a', 'b'])).toEqual({ me: 334, a: 333, b: 333 })
    expect(Object.values(equalShares(99999, ['a', 'b', 'c', ME])).reduce((x, y) => x + y)).toBe(99999)
  })
})

describe('balances and totals', () => {
  it('counts what friends owe when I paid, what I owe when they paid, and settlements', () => {
    const b = book()
    b.bills.push(toBill('1', { title: 'Dinner', amount: 300000, date: today, paidBy: ME, people: [ME, 'a', 'b'] }))
    b.bills.push(toBill('2', { title: 'Cab', amount: 60000, date: today, paidBy: 'b', people: [ME, 'b'] }))
    // Asha paid for Bilal alone: nothing between them and me.
    b.bills.push(toBill('3', { title: 'Snacks', amount: 10000, date: today, paidBy: 'a', people: [ME, 'a', 'b'] }))
    expect(balances(b)).toEqual({ a: 100000 - 3334, b: 100000 - 30000 })
    b.settlements.push({ id: 's', date: today, friendId: 'a', amount: 96666, dir: 'in' })
    b.settlements.push({ id: 't', date: today, friendId: 'b', amount: 5000, dir: 'out' })
    expect(balances(b)).toEqual({ a: 0, b: 75000 })
    expect(totals(b)).toEqual({ owedToMe: 75000, iOwe: 0 })
  })
})

describe('checkBill', () => {
  const ok = { title: 'Goa', amount: 500000, date: today, paidBy: ME, people: [ME, 'a'] }
  it('accepts a good bill and explains each problem', () => {
    expect(checkBill(ok, book(), today)).toBeNull()
    expect(checkBill({ ...ok, title: ' ' }, book(), today)).toMatch(/what it was for/)
    expect(checkBill({ ...ok, amount: 0 }, book(), today)).toMatch(/cost/)
    expect(checkBill({ ...ok, date: '2027-01-01' }, book(), today)).toMatch(/date/)
    expect(checkBill({ ...ok, paidBy: 'zz' }, book(), today)).toMatch(/who paid/)
    expect(checkBill({ ...ok, people: [ME] }, book(), today)).toMatch(/someone other/)
    expect(checkBill({ ...ok, people: [ME, ME] }, book(), today)).toMatch(/once/)
    expect(checkBill({ ...ok, paidBy: 'a', people: ['a', 'b'] }, book(), today)).toMatch(/yourself/)
  })
})

describe('friends and UPI', () => {
  it('checks names and UPI IDs', () => {
    expect(checkFriend('Chen', '', book())).toBeNull()
    expect(checkFriend('asha', '', book())).toMatch(/already/)
    expect(checkFriend('Asha', '', book(), 'a')).toBeNull()
    expect(checkFriend('Chen', 'not-an-id', book())).toMatch(/UPI ID/)
    expect(isUpi('chen.k@oksbi')).toBe(true)
    expect(isUpi('chen@')).toBe(false)
  })
  it('builds a UPI link with the amount in rupees and the text encoded', () => {
    expect(upiLink('bilal@okaxis', 'Bilal K', 30050, 'Goa trip')).toBe(
      'upi://pay?pa=bilal@okaxis&pn=Bilal%20K&am=300.50&cu=INR&tn=Goa%20trip',
    )
  })
})
