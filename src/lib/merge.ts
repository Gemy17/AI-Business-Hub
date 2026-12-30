/*
 * Combining two people's changes. Compares both copies with the last one they shared (the base), so each person's
 * edits are kept. Only when both changed the very same thing does one win: the change being saved now.
 */
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** Same content, whatever order the keys are in (the database reorders them). */
export function eq(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => eq(x, b[i]))
  if (!isObj(a) || !isObj(b)) return false
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => k in b && eq(a[k], b[k]))
}

function idOf(x: unknown): string | undefined {
  if (typeof x === 'string' || typeof x === 'number') return 'v:' + x
  if (!isObj(x)) return undefined
  if (x.id) return 'id:' + x.id
  if (x.toolId) return `tool:${x.toolId}:${x.widgetId ?? ''}`
  for (const k of ['network', 'key', 'name', 'at']) if (x[k]) return `${k}:${x[k]}`
  return undefined
}
/** Lists of items that can be told apart, or null when they can't (then the list counts as one thing). */
function byId(list: unknown[]) {
  const m = new Map<string, unknown>()
  for (const x of list) { const id = idOf(x); if (!id || m.has(id)) return null; m.set(id, x) }
  return m
}

export function merge3(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (eq(mine, theirs) || eq(theirs, base)) return mine
  if (eq(mine, base)) return theirs
  if (isObj(mine) && isObj(theirs)) {
    const b = isObj(base) ? base : {}
    const out: Obj = {}
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = merge3(b[k], mine[k], theirs[k])
      if (v !== undefined) out[k] = v
    }
    return out
  }
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const m = byId(mine), t = byId(theirs), b = byId(Array.isArray(base) ? base : [])
    if (!m || !t || !b) return mine
    // Keep my order, or theirs when only they changed it. Items the other person added go where they had them.
    const add = (first: Map<string, unknown>, second: Map<string, unknown>) => {
      const ids = [...first.keys()]
      let after = -1
      for (const id of second.keys()) {
        const i = ids.indexOf(id)
        if (i >= 0) after = i
        else ids.splice(++after, 0, id)
      }
      return ids
    }
    const kept = [...b.keys()].filter((id) => m.has(id) && t.has(id))
    const moved = !eq([...m.keys()].filter((id) => kept.includes(id)), kept)
    return (moved ? add(m, t) : add(t, m)).map((id) => merge3(b.get(id), m.get(id), t.get(id))).filter((x) => x !== undefined)
  }
  return mine
}
