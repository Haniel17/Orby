// Things a person wants to buy, most wanted first. Prices are whole paise, like everything else in Orby.

export type WishPriority = 1 | 2 | 3
export interface Wish {
  id: string
  name: string
  priority: WishPriority
  price?: number // paise
  link?: string // an http(s) address, opened in a new tab
  bought?: true
  added: string // YYYY-MM-DD
}
export type WishInput = { name: string; priority: WishPriority; price?: number; link?: string }
export type WishError = { field: 'name' | 'price' | 'link'; message: string }

export const WISH_NAME_MAX = 60
export const WISH_LINK_MAX = 500
export const PRIORITY_LABEL: Record<WishPriority, string> = { 1: 'Must have', 2: 'Want', 3: 'Someday' }

// Only http and https: a saved javascript: or data: address would run when tapped.
export function safeLink(text: string): string | null {
  try {
    const url = new URL(text.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') && text.trim().length <= WISH_LINK_MAX ? url.href : null
  } catch {
    return null
  }
}

export function checkWishInput(i: WishInput): WishError | null {
  const name = i.name.trim()
  if (name === '') return { field: 'name', message: 'Name it, like "Running shoes".' }
  if (name.length > WISH_NAME_MAX) return { field: 'name', message: `Keep it to ${WISH_NAME_MAX} characters.` }
  if (i.price !== undefined && (!Number.isSafeInteger(i.price) || i.price <= 0))
    return { field: 'price', message: 'Enter a price above zero, or leave it empty.' }
  if (i.link !== undefined && safeLink(i.link) === null)
    return { field: 'link', message: 'Paste a full web address starting with https://' }
  return null
}

export const toWish = (id: string, added: string, i: WishInput): Wish => ({
  id,
  added,
  name: i.name.trim(),
  priority: i.priority,
  ...(i.price !== undefined ? { price: i.price } : {}),
  ...(i.link !== undefined ? { link: safeLink(i.link)! } : {}),
})

// Still to buy first, then by priority, then the oldest wish first: it has waited longest.
export const sortWishes = (list: Wish[]) =>
  [...list].sort(
    (a, b) => Number(!!a.bought) - Number(!!b.bought) || a.priority - b.priority || (a.added < b.added ? -1 : a.added > b.added ? 1 : 0),
  )

export const openWishes = (list: Wish[]) => sortWishes(list).filter(w => !w.bought)

// What the open wishes with a price add up to.
export const wishTotal = (list: Wish[]) => list.reduce((s, w) => s + (w.bought ? 0 : (w.price ?? 0)), 0)
