// What changed between two copies of the saved state, so a save carries a few hundred bytes instead of everything.
// Used by the browser to make a patch and by api/state to apply it; the result gets the same checks as a whole state.
type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x)

// `patch` is a JSON Merge Patch (RFC 7396): objects merge key by key, null removes a key, anything else replaces.
// Transactions, the one list that keeps growing, go by id: `put` adds or replaces, `drop` removes.
export interface Patch {
  patch: Obj
  put: Obj[]
  drop: string[]
}
export const isPatch = (x: unknown): x is Patch =>
  isObj(x) && isObj(x.patch) && Array.isArray(x.put) && x.put.every(isObj) && Array.isArray(x.drop)

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]))
  if (!isObj(a) || !isObj(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]))
}

function diff(from: Obj, to: Obj): Obj {
  const out: Obj = {}
  for (const k of Object.keys(from)) if (!Object.hasOwn(to, k)) out[k] = null
  for (const [k, v] of Object.entries(to)) {
    const old = Object.hasOwn(from, k) ? from[k] : undefined
    if (!same(old, v)) out[k] = isObj(old) && isObj(v) ? diff(old, v) : v
  }
  return out
}

function merge(onto: unknown, patch: Obj): Obj {
  const out = new Map(Object.entries(isObj(onto) ? onto : {}))
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) out.delete(k)
    else out.set(k, isObj(v) ? merge(out.get(k), v) : v)
  }
  return Object.fromEntries(out)
}

export function applyPatch(state: Obj, { patch, put, drop }: Patch): Obj {
  const { txns, ...rest } = state
  const gone = new Set(drop)
  const changed = new Map(put.map(t => [t.id, t]))
  const kept = (txns as Obj[])
    .filter(t => !gone.has(t.id as string))
    .map(t => {
      const next = changed.get(t.id) ?? t
      changed.delete(t.id)
      return next
    })
  return { ...merge(rest, patch), txns: [...kept, ...changed.values()] }
}

// Null when a patch would not give exactly `to` (a restored backup in another order, say): then all of it is sent.
export function makePatch(from: unknown, to: unknown): Patch | null {
  if (!isObj(from) || !isObj(to) || !Array.isArray(from.txns) || !Array.isArray(to.txns)) return null
  const { txns: before, ...restBefore } = from as { txns: Obj[] }
  const { txns: after, ...restAfter } = to as { txns: Obj[] }
  const old = new Map(before.map(t => [t.id, t]))
  const ids = new Set(after.map(t => t.id))
  const made = {
    patch: diff(restBefore, restAfter),
    put: after.filter(t => !same(old.get(t.id), t)),
    drop: before.map(t => t.id as string).filter(id => !ids.has(id)),
  }
  return same(applyPatch(from, made), to) ? made : null
}
