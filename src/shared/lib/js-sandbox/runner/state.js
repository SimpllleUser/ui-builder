/*
 * The top-level variables: what they are, how they are called, and how they changed from one statement to the next.
 * The history is a comparison of copies taken between statements, so it needs no watcher of its own.
 */
const MAX_STEPS = 100
const MAX_CHECKS = 3000

const variables = new Map()
const computeds = new WeakSet()
const timeline = []
let line = 0
/** Inside a computed or an effect, reading the state would make it a dependency, so nothing is compared there. */
let tracking = 0
let checks = 0

function kindOf(value) {
  if (computeds.has(value)) return 'computed'
  if (Vue.isRef(value)) return 'ref'
  if (Vue.isReactive(value)) return 'reactive'
  return typeof value === 'function' ? 'function' : 'plain'
}

const isTree = value => value !== null && typeof value === 'object'

/** A copy to compare later, without refs and proxies. */
function copy(value, depth = 0, seen = new Set()) {
  if (Vue.isRef(value)) return copy(value.value, depth, seen)
  const raw = Vue.toRaw(value)
  if (!isTree(raw)) return typeof raw === 'function' ? safe(raw) : raw
  if (seen.has(raw) || depth >= MAX_DEPTH) return '…'
  seen.add(raw)
  const inner = item => copy(item, depth + 1, seen)
  let result
  if (Array.isArray(raw)) result = raw.slice(0, MAX_ITEMS).map(inner)
  else if (raw instanceof Set || raw instanceof Map) result = [...raw].slice(0, MAX_ITEMS).map(inner)
  else if (raw instanceof Date) result = raw.toISOString()
  else
    result = Object.fromEntries(
      Object.keys(raw)
        .slice(0, MAX_ITEMS)
        .map(key => [key, inner(raw[key])]),
    )
  seen.delete(raw)
  return result
}

function copyOf(name) {
  try {
    const value = variables.get(name).read()
    const result = copy(value)
    return failed.has(value) ? failed.get(value) : result
  } catch (error) {
    return failureText(error)
  }
}

/** The paths that differ. A list of another length is shown whole: matching its items would be guessing. */
function difference(before, after, path, found) {
  if (Object.is(before, after)) return found
  const isSameShape =
    isTree(before) &&
    isTree(after) &&
    Array.isArray(before) === Array.isArray(after) &&
    (!Array.isArray(before) || before.length === after.length)
  if (!isSameShape) {
    found.push({ path, from: safe(before), to: safe(after) })
    return found
  }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)]))
    difference(before[key], after[key], `${path}.${key}`, found)
  return found
}

const touches = (path, other) => path === other || path.startsWith(`${other}.`) || other.startsWith(`${path}.`)

/** Records what changed since the last look as done by the current line. */
function checkpoint() {
  if (tracking || checks > MAX_CHECKS || timeline.length >= MAX_STEPS) return
  checks++
  const changes = []
  for (const [name, variable] of variables) {
    if (variable.kind === 'function') continue
    const next = copyOf(name)
    const found = difference(variable.last, next, name, [])
    variable.last = next
    for (const change of found) changes.push({ ...change, name, isComputed: variable.kind === 'computed', because: [] })
  }
  if (!changes.length) return
  // A computed changed because of whatever it reads that changed in the same step.
  for (const change of changes.filter(item => item.isComputed)) {
    const needs = dependencyNames(variables.get(change.name).dependencies)
    change.because = changes
      .filter(other => other.name !== change.name && needs.some(need => touches(other.path, need)))
      .map(other => other.path)
  }
  changes.sort((first, second) => first.isComputed - second.isComputed)
  timeline.push({ line, changes })
}

function declare(name, read) {
  const variable = { read, initial: '', kind: 'plain', last: undefined, dependencies: new Set() }
  variables.set(name, variable)
  try {
    const value = read()
    variable.kind = kindOf(value)
    variable.initial = safe(value)
    // Filled while the computed was first read, whichever name it ends up under.
    if (variable.kind === 'computed') variable.dependencies = dependenciesOf.get(value) ?? variable.dependencies
    variable.last = copyOf(name)
  } catch (error) {
    variable.initial = failureText(error)
  }
}

/** What each computed read the last time it was worked out, as `[target, key]` pairs. */
const dependenciesOf = new WeakMap()

/** The path of `target[key]` through a top-level variable, or null when it belongs to none. */
function nameOf(target, key) {
  const wanted = Vue.toRaw(target)
  const member = path => (typeof key === 'symbol' || key === 'length' ? path : `${path}.${key}`)
  const search = (value, path, depth, seen) => {
    if (value === wanted) return member(path)
    if (!isTree(value) || depth >= MAX_DEPTH || seen.has(value)) return null
    seen.add(value)
    for (const [name, item] of Object.entries(value)) {
      const found = search(Vue.toRaw(item), `${path}.${name}`, depth + 1, seen)
      if (found) return found
    }
    return null
  }
  for (const [name, { read }] of variables) {
    let value
    try {
      value = read()
    } catch {
      continue
    }
    if (value === target) return name
    // The object a ref holds, without reading `.value`, which would be tracked.
    const held = Vue.isRef(value) ? Vue.toRaw(value._rawValue ?? value._value) : Vue.toRaw(value)
    const found = isTree(held) ? search(held, name, 0, new Set()) : null
    if (found) return found
  }
  return null
}

const dependencyNames = dependencies => [
  ...new Set([...dependencies].map(({ target, key }) => nameOf(target, key)).filter(Boolean)),
]

const MAX_NODES = 500

/** The parts of an object or a list, to open one level at a time. */
function childrenOf(value, depth = 0, budget = { left: MAX_NODES }, seen = new Set()) {
  const raw = Vue.toRaw(Vue.isRef(value) ? value.value : value)
  if (!isTree(raw) || seen.has(raw) || depth >= MAX_DEPTH || raw instanceof Date) return []
  seen.add(raw)
  let entries
  if (raw instanceof Map) entries = [...raw].map(([key, item]) => [safe(key), item])
  else if (raw instanceof Set) entries = [...raw].map((item, index) => [String(index), item])
  else entries = Object.entries(raw)
  const children = entries.slice(0, MAX_ITEMS).flatMap(([key, item]) => {
    if (budget.left-- <= 0) return []
    return [{ key, text: safe(item), children: childrenOf(item, depth + 1, budget, seen) }]
  })
  seen.delete(raw)
  return children
}

function variableStates() {
  return [...variables].map(([name, { read, initial, kind, dependencies }]) => {
    const dependsOn = dependencyNames(dependencies).filter(item => item !== name)
    try {
      const value = read()
      const text = safe(value)
      return { name, kind, initial, text, dependsOn, children: failed.has(value) ? [] : childrenOf(value) }
    } catch (error) {
      return { name, kind, initial, text: failureText(error), dependsOn, children: [] }
    }
  })
}
