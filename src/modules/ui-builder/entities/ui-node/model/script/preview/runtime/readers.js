/*
 * Who shows a variable, from what Vue's reactivity saw: each element's expressions are read again inside a computed,
 * which collects exactly what they touched, so only the branch that was taken counts. The collected links (`deps`,
 * `nextDep`, `dep.computed`) are internals of Vue; the tests run this file against the installed Vue.
 */

/** The reads of the expressions of every drawn element, by key. */
const drawnReads = new Map()
/** The variable pointed at in the editor, or null. */
let watched = null

const linksOf = subscriber => {
  const deps = []
  for (let link = subscriber.deps; link; link = link.nextDep) deps.push(link.dep)
  return deps
}

function depsOf(read) {
  const probe = computed(() => {
    try {
      read()
    } catch {
      // What was read before the error still counts.
    }
    return {}
  })
  void probe.value
  return linksOf(probe)
}

/** The dependencies together with everything computed ones were worked out from. */
function withSources(deps, found = new Set()) {
  for (const dep of deps) {
    if (found.has(dep)) continue
    found.add(dep)
    if (dep.computed) withSources(linksOf(dep.computed), found)
  }
  return found
}

/** The scopes the watched variable lives in: one copy, every copy of an element, or the shared and page names. */
function scopesOf({ name, copy, owner }) {
  const found = copy
    ? [instances.get(copy)?.names]
    : owner
      ? [...instances.values()].filter(instance => instance.nodeId === owner).map(instance => instance.names)
      : [exposed.get(name)]
  return found.filter(names => names && name in names)
}

/** A computed value is itself the variable; of other data every part of it is. */
function variableDeps(names, name) {
  const own = depsOf(() => names[name])
  return own.some(dep => dep.computed) ? own : depsOf(() => __plain(names[name]))
}

function readerKeys(target) {
  const wanted = new Set(scopesOf(target).flatMap(names => variableDeps(names, target.name)))
  if (!wanted.size) return []
  return [...drawnReads]
    .filter(([, reads]) => [...withSources(depsOf(() => reads.forEach(read => read())))].some(dep => wanted.has(dep)))
    .map(([key]) => key)
}
