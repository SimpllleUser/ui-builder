/*
 * What survives the code being changed: the data of every script is written down with enough detail to rebuild maps,
 * sets, dates and objects of classes, and put back into the next run where the code starts the name the same way.
 */

/** The data of the run before, waiting to be taken over, by scope and name. */
let memory = {}
/** The data of this run, by scope: its refs and reactives, and how each one started. */
const kept = new Map()
/** What was taken over, so it can be put back when something that runs again, such as a request, replaces it. */
const carried = new Map()
let isCarrying = false

function encode(value, depth = 0, path = new Set()) {
  const raw = Vue.toRaw(unref(value))
  if (raw === undefined) return { kind: 'undefined' }
  if (typeof raw === 'bigint') return { kind: 'bigint', value: String(raw) }
  if (typeof raw === 'function' || typeof raw === 'symbol') return { kind: 'code' }
  if (raw === null || typeof raw !== 'object') return raw
  if (raw instanceof Date) return { kind: 'date', value: raw.getTime() }
  if (path.has(raw) || depth >= MAX_DEPTH) throw new Error('Too deep to remember')
  path.add(raw)
  const inner = item => encode(item, depth + 1, path)
  let result
  if (Array.isArray(raw)) result = { kind: 'list', items: raw.map(inner) }
  else if (raw instanceof Map) result = { kind: 'map', items: [...raw].map(([k, v]) => [inner(k), inner(v)]) }
  else if (raw instanceof Set) result = { kind: 'set', items: [...raw].map(inner) }
  else
    result = {
      kind: 'object',
      type: raw.constructor?.name ?? 'Object',
      fields: Object.entries(raw).map(([key, item]) => [key, inner(item)]),
    }
  path.delete(raw)
  return result
}

/** The value as text, or null when it cannot be written down. */
function encodeText(value) {
  try {
    return JSON.stringify(encode(value))
  } catch {
    return null
  }
}

/**
 * Rebuilds a value. `current` is what the new code has in that place: functions come from it, and so do objects of
 * classes, whose class only the new code has.
 */
function decode(node, current) {
  if (node === null || typeof node !== 'object') return node
  const raw = Vue.toRaw(current)
  switch (node.kind) {
    case 'undefined':
      return undefined
    case 'bigint':
      return BigInt(node.value)
    case 'code':
      return current
    case 'date':
      return new Date(node.value)
    case 'list':
      return node.items.map((item, index) => decode(item, raw?.[index]))
    case 'set':
      return new Set(node.items.map(item => decode(item)))
    case 'map':
      return new Map(
        node.items.map(([k, v]) => {
          const key = decode(k)
          return [key, decode(v, raw instanceof Map ? raw.get(key) : undefined)]
        }),
      )
    default:
      return decodeObject(node, raw)
  }
}

function decodeObject({ type, fields }, current) {
  const isPlain = type === 'Object'
  const isSame = current !== null && typeof current === 'object' && (current.constructor?.name ?? 'Object') === type
  if (!isPlain && !isSame) throw new Error(`No ${type} here to fill`)
  const target = isPlain ? {} : current
  for (const [key, item] of fields) target[key] = decode(item, isSame ? current[key] : undefined)
  if (isPlain && isSame)
    for (const [key, item] of Object.entries(current)) if (typeof item === 'function') target[key] = item
  return target
}

/** Puts a remembered value into a ref or a reactive object, keeping the ref or object itself. */
function fill(target, text) {
  const saved = JSON.parse(text)
  try {
    if (Vue.isRef(target)) {
      target.value = decode(saved, Vue.toRaw(target.value))
      // An object of a class is filled in place, which a ref does not notice by itself.
      Vue.triggerRef(target)
      return
    }
    const raw = Vue.toRaw(target)
    if (raw instanceof Map || raw instanceof Set) {
      const next = decode(saved, raw)
      target.clear()
      if (raw instanceof Map) next.forEach((value, key) => target.set(key, value))
      else next.forEach(value => target.add(value))
    } else if (Array.isArray(raw)) target.splice(0, target.length, ...decode(saved, raw))
    else {
      const names = new Set(saved.fields.map(([key]) => key))
      for (const key of Object.keys(raw)) if (!names.has(key) && typeof raw[key] !== 'function') delete target[key]
      for (const [key, item] of saved.fields) target[key] = decode(item, raw[key])
    }
  } catch {
    // What cannot be rebuilt starts as the new code says.
  }
}

/** Right after a declaration, so that what follows, watchers included, already sees what was taken over. */
function __keep(scopeId, names) {
  const scope = kept.get(scopeId) ?? { names: {}, initial: {} }
  kept.set(scopeId, scope)
  for (const [name, value] of Object.entries(names)) {
    const initial = encodeText(value)
    if (initial === null) continue
    scope.names[name] = value
    scope.initial[name] = initial
    const old = memory[scopeId]?.[name]
    if (!old || old.initial !== initial || old.current === initial) continue
    fill(value, old.current)
    if (!carried.has(scopeId)) carried.set(scopeId, {})
    carried.get(scopeId)[name] = old.current
  }
}

function putBack(scopeId) {
  for (const [name, text] of Object.entries(carried.get(scopeId) ?? {})) {
    const value = kept.get(scopeId)?.names[name]
    if (value && encodeText(value) !== text) fill(value, text)
  }
}

/** The end of a script: what it did to taken-over data while starting up is undone, and the offer is used up. */
function __settle(scopeId) {
  putBack(scopeId)
  delete memory[scopeId]
}

const putBackAll = () => [...carried.keys()].forEach(putBack)

function forget(scopeId) {
  kept.delete(scopeId)
  carried.delete(scopeId)
}

/** Once the person does something, what the code writes is newer than what was taken over. */
function stopCarrying() {
  isCarrying = false
  carried.clear()
}

const remembered = () =>
  Object.fromEntries(
    [...kept].map(([scopeId, { names, initial }]) => [
      scopeId,
      Object.fromEntries(
        Object.entries(names).flatMap(([name, value]) => {
          const current = encodeText(value)
          return current === null ? [] : [[name, { initial: initial[name], current }]]
        }),
      ),
    ]),
  )
