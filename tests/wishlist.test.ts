import { describe, it, expect } from 'vitest'
import { checkWishInput, openWishes, safeLink, sortWishes, wishTotal, type Wish } from '@/lib/wishlist'
import { readState } from '@/lib/saved-state'
import { emptyState } from '@/lib/sample-data'
import { orbyReducer } from '@/lib/store'

const wish = (id: string, priority: 1 | 2 | 3, added: string, extra: Partial<Wish> = {}): Wish => ({
  id,
  name: id,
  priority,
  added,
  ...extra,
})

describe('wishlist', () => {
  it('needs a name, a positive whole-paise price if any, and a web link if any', () => {
    expect(checkWishInput({ name: 'Shoes', priority: 1 })).toBeNull()
    expect(checkWishInput({ name: '  ', priority: 1 })?.field).toBe('name')
    expect(checkWishInput({ name: 'a'.repeat(61), priority: 1 })?.field).toBe('name')
    expect(checkWishInput({ name: 'Shoes', priority: 1, price: 0 })?.field).toBe('price')
    expect(checkWishInput({ name: 'Shoes', priority: 1, price: 12.5 })?.field).toBe('price')
    expect(checkWishInput({ name: 'Shoes', priority: 1, link: 'shop.com/shoes' })?.field).toBe('link')
  })

  it('only keeps http and https links', () => {
    expect(safeLink('https://shop.example/shoes')).toBe('https://shop.example/shoes')
    expect(safeLink('javascript:alert(1)')).toBeNull()
    expect(safeLink('data:text/html,hi')).toBeNull()
  })

  it('puts open wishes first by priority then age, bought last, and totals only what is left', () => {
    const list = [
      wish('c', 3, '2026-12-01'),
      wish('b', 1, '2026-12-10'),
      wish('a', 1, '2026-12-02', { bought: true, price: 500 }),
      wish('d', 1, '2026-12-05', { price: 250 }),
    ]
    expect(sortWishes(list).map(w => w.id)).toEqual(['d', 'b', 'c', 'a'])
    expect(openWishes(list).map(w => w.id)).toEqual(['d', 'b', 'c'])
    expect(wishTotal(list)).toBe(250)
  })

  it('adds, edits, marks bought and removes through the store, and saves round trip', () => {
    let s = orbyReducer(emptyState(new Date('2026-12-16T10:00:00Z')), {
      type: 'addWish',
      id: 'w1',
      today: '2026-12-16',
      input: { name: ' Headphones ', priority: 2, price: 1_299_900, link: 'https://shop.example/hp' },
    })
    expect(s.wishlist).toEqual([
      { id: 'w1', name: 'Headphones', priority: 2, price: 1_299_900, link: 'https://shop.example/hp', added: '2026-12-16' },
    ])
    expect(orbyReducer(s, { type: 'addWish', id: 'w2', today: '2026-12-16', input: { name: '', priority: 1 } })).toBe(s)
    s = orbyReducer(s, { type: 'toggleWishBought', id: 'w1' })
    s = orbyReducer(s, { type: 'updateWish', id: 'w1', input: { name: 'Headphones', priority: 1 } })
    expect(s.wishlist![0]).toEqual({ id: 'w1', name: 'Headphones', priority: 1, added: '2026-12-16', bought: true })
    const loaded = readState(JSON.stringify(s))
    expect(loaded.recovered).toBe(false)
    expect(loaded.state.wishlist).toEqual(s.wishlist)
    // A link edited in storage to run script is refused on load.
    expect(readState(JSON.stringify({ ...s, wishlist: [{ ...s.wishlist![0], link: 'javascript:alert(1)' }] })).recovered).toBe(true)
    s = orbyReducer(s, { type: 'toggleWishBought', id: 'w1' })
    expect(s.wishlist![0].bought).toBeUndefined()
    s = orbyReducer(s, { type: 'removeWish', id: 'w1' })
    expect(s.wishlist).toEqual([])
  })
})
