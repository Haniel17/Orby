import { describe, expect, it } from 'vitest'
import { sampleState } from '../src/lib/sample-data'
import { applyPatch, isPatch, makePatch } from '../src/lib/state-patch'

type Obj = Record<string, unknown>
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x))
const base = () => copy(sampleState()) as unknown as Obj & { txns: Obj[]; profile: Obj }
const PHOTO = `data:image/png;base64,${'A'.repeat(100_000)}`

describe('state patches', () => {
  it('sends one changed transaction, not the rest', () => {
    const from = { ...base(), profile: { name: 'Asha', photo: PHOTO } }
    const to = copy(from)
    to.txns.push({ ...to.txns[0], id: 'new' })
    const made = makePatch(from, to)!
    expect(made).toEqual({ patch: {}, put: [to.txns.at(-1)], drop: [] })
    expect(JSON.stringify(made).length).toBeLessThan(400)
  })

  it('leaves the pictures out when something beside them changes', () => {
    const from = { ...base(), orbit: { days: {}, habits: [], pics: [{ id: 'p', text: '', src: PHOTO }] } }
    const to = { ...from, orbit: { ...from.orbit, days: { '2026-12-22': { water: 1 } } } }
    expect(makePatch(from, to)!.patch).toEqual({ orbit: { days: { '2026-12-22': { water: 1 } } } })
  })

  it('removes what was removed', () => {
    const to: Obj = { ...base(), txns: base().txns.slice(1) }
    const from = { ...base(), theme: 'sky' }
    expect(makePatch(from, to)).toEqual({ patch: { theme: null }, put: [], drop: [from.txns[0].id] })
  })

  it('gives up, so all of it is sent, when a patch cannot say it', () => {
    const from = base()
    expect(makePatch(null, from)).toBeNull()
    expect(makePatch(from, { ...from, txns: from.txns.toReversed() })).toBeNull()
    expect(makePatch(from, { ...from, txns: [...from.txns, from.txns[0]] })).toBeNull()
    expect(makePatch(from, { ...from, theme: null })).toBeNull()
  })

  it('is safe to apply twice and leaves what it was given alone', () => {
    const from = base()
    const to = { ...copy(from), txns: [...copy(from.txns).slice(2), { ...from.txns[0], id: 'x' }], payday: 9 }
    const made = makePatch(from, to)!
    const before = copy(from)
    expect(applyPatch(applyPatch(from, made), made)).toEqual(to)
    expect(from).toEqual(before)
  })

  it('refuses other shapes and never reaches a prototype', () => {
    for (const x of [null, [], {}, base(), { patch: [], put: [], drop: [] }, { patch: {}, put: [1], drop: [] }])
      expect(isPatch(x)).toBe(false)
    applyPatch({ txns: [] }, JSON.parse('{"patch":{"__proto__":{"bad":1},"constructor":{"prototype":{"bad":1}}},"put":[],"drop":[]}'))
    expect(({} as Obj).bad).toBeUndefined()
  })

  it('ends up exactly right after thousands of random changes', () => {
    let seed = 7
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    let held = base()
    for (let i = 0; i < 3000; i++) {
      const next = copy(held) as Obj & { txns: Obj[]; profile: Obj }
      for (let j = pick(3); j >= 0; j--)
        [
          () => next.txns.push({ ...held.txns[0], id: `t${i}-${j}`, amount: pick(1e6) }),
          () => next.txns.length > 1 && next.txns.splice(pick(next.txns.length), 1),
          () => next.txns[pick(next.txns.length)] && (next.txns[pick(next.txns.length)].amount = pick(1e6)),
          () => (next.budgets = pick(2) ? {} : { food: pick(1e6) + 1 }),
          () => (next.profile = pick(2) ? { name: `n${i}` } : { name: 'n', photo: `p${i}` }),
          () => (pick(2) ? delete next.orbit : (next.orbit = { days: { [`d${pick(5)}`]: { water: pick(9) } } })),
          () => (next.tasks = Array.from({ length: pick(4) }, (_, id) => ({ id, n: pick(9) }))),
        ][pick(7)]()
      const made = makePatch(held, next)
      expect(made).not.toBeNull()
      expect(applyPatch(held, JSON.parse(JSON.stringify(made)))).toEqual(next)
      held = next
    }
  })
})
