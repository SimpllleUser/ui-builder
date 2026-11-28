/* Vue's functions as the code sees them: they report errors, dependencies, what triggered a watcher and its calls. */
const MAX_CALLS = 20
const MAX_TRIGGERS = 10

const watchers = []
/** The watcher call being run, which what is logged belongs to as well. */
let activeCall = null

function reportAt(at, error) {
  const text = describeError(error)
  // A computed that keeps failing would otherwise report the same thing on every read.
  if (!records.some(item => item.kind === 'error' && item.line === at && item.text === text)) record('error', at, text)
}

/**
 * The same function, reporting what it throws beside the line it was set up on. `isSwallowed` is for watchers: Vue's
 * development build would throw their errors again, out of the code's reach.
 */
function reporting(at, run, { onFailure = () => {}, isSwallowed = false } = {}) {
  if (typeof run !== 'function') return run
  return (...args) => {
    const report = error => {
      reportAt(at, error)
      onFailure(error)
    }
    try {
      const result = run(...args)
      if (!(result instanceof Promise)) return result
      return isSwallowed ? result.catch(report) : (result.catch(report), result)
    } catch (error) {
      report(error)
      if (isSwallowed) return undefined
      throw error
    }
  }
}

/** Runs something whose reads Vue tracks. */
function whileTracking(run) {
  tracking++
  try {
    return run()
  } finally {
    tracking--
  }
}

function register(kind) {
  const watcher = { kind, line, count: 0, calls: [], dependencies: new Set(), seen: timeline.length }
  watchers.push(watcher)
  return watcher
}

const noteDependency =
  watcher =>
  ({ target, key }) =>
    watcher.dependencies.add({ target, key })

/** Runs one call of a watcher, attributing what it logs and changes to the watcher's own line. */
function track(watcher, from, to, run, isEffect) {
  // Not inside an effect: reading the state there would make all of it a dependency.
  if (!isEffect) checkpoint()
  const call = { from, to, logs: [], steps: [watcher.seen, timeline.length] }
  watcher.count++
  watcher.calls.push(call)
  if (watcher.calls.length > MAX_CALLS) watcher.calls.shift()
  const before = { line, activeCall }
  line = watcher.line
  activeCall = call
  schedule()
  try {
    return isEffect ? whileTracking(run) : run()
  } finally {
    if (isEffect) queueMicrotask(() => (checkpoint(), schedule()))
    else checkpoint()
    watcher.seen = timeline.length
    line = before.line
    activeCall = before.activeCall
  }
}

/**
 * What caused a call: the changes since the call before it to what the watcher reads. Vue's own trigger event does
 * not arrive for changes that come through a computed, so the history is asked instead.
 */
function triggersOf(watcher, { steps: [from, to] }) {
  const needs = dependencyNames(watcher.dependencies)
  const found = new Map()
  for (const step of timeline.slice(from, to))
    for (const change of step.changes) {
      if (!needs.some(need => touches(change.path, need))) continue
      const why = change.because.length ? ` (бо ${change.because.join(', ')})` : ''
      found.set(`${change.path}:${step.line}`, { path: `${change.path}${why}`, line: step.line })
    }
  return [...found.values()].slice(0, MAX_TRIGGERS)
}

const watcherStates = () =>
  watchers.map(watcher => ({
    kind: watcher.kind,
    line: watcher.line,
    count: watcher.count,
    calls: watcher.calls.map(call => ({ ...call, triggeredBy: triggersOf(watcher, call) })),
  }))

const trackedVue = {
  computed(source, options) {
    const at = line
    let result
    const dependencies = new Set()
    const getter = typeof source === 'function' ? source : source.get
    const reported = reporting(
      at,
      (...args) => {
        const value = getter(...args)
        failed.delete(result)
        return value
      },
      { onFailure: error => failed.set(result, failureText(error)) },
    )
    const get = (...args) => {
      dependencies.clear()
      return whileTracking(() => reported(...args))
    }
    result = Vue.computed(typeof source === 'function' ? get : { get, set: reporting(at, source.set) }, {
      ...options,
      onTrack: ({ target, key }) => dependencies.add({ target, key }),
    })
    computeds.add(result)
    dependenciesOf.set(result, dependencies)
    return result
  },
  watch(source, callback, options) {
    const watcher = register('watch')
    const wrapSource = item =>
      typeof item === 'function'
        ? reporting(watcher.line, (...args) => whileTracking(() => item(...args)), { isSwallowed: true })
        : item
    const reported = reporting(watcher.line, callback, { isSwallowed: true })
    let isFirst = true
    return Vue.watch(
      Array.isArray(source) ? source.map(wrapSource) : wrapSource(source),
      (value, old, onCleanup) => {
        // With `immediate` the first call has no old value; a deep watcher gets the same object twice.
        const isSameObject = old === value && value !== null && typeof value === 'object'
        const from = (isFirst && options?.immediate) || isSameObject ? '' : safe(old)
        isFirst = false
        return track(watcher, from, safe(value), () => reported(value, old, onCleanup), false)
      },
      { ...options, onTrack: noteDependency(watcher) },
    )
  },
  watchEffect(effect, options) {
    const watcher = register('watchEffect')
    const reported = reporting(watcher.line, effect, { isSwallowed: true })
    return Vue.watchEffect(onCleanup => track(watcher, '', '', () => reported(onCleanup), true), {
      ...options,
      onTrack: noteDependency(watcher),
    })
  },
}
