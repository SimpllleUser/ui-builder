/* Runs inside a worker of a sandboxed frame, after Vue's global build. Plain JavaScript: it is shipped as text. */
;(() => {
  const MAX_RECORDS = 500
  const MAX_CALLS = 20
  const MAX_TEXT = 300
  const MAX_DEPTH = 4
  const FLUSH_DELAY = 30
  /** Shorter than the sandbox's time limit, which is for a thread that cannot answer at all. */
  const WAITING_AFTER = 1200
  const VUE_NAMES = [
    'ref',
    'reactive',
    'computed',
    'watch',
    'watchEffect',
    'readonly',
    'shallowRef',
    'shallowReactive',
    'toRef',
    'toRefs',
    'toRaw',
    'unref',
    'isRef',
    'isReactive',
    'nextTick',
    'triggerRef',
    'effectScope',
  ]
  const send = self.postMessage.bind(self)
  const records = []
  const variables = new Map()
  const watchers = []
  const computeds = new WeakSet()
  /** Computeds whose last evaluation threw: reading them again would quietly give the old value. */
  const failed = new WeakMap()
  /** The watcher call being run, which what is logged belongs to as well. */
  let activeCall = null
  let line = 0
  let flushing = false

  function format(value, depth = 0, seen = new Set()) {
    if (Vue.isRef(value)) {
      const inner = value.value
      return failed.has(value) ? failed.get(value) : format(inner, depth, seen)
    }
    if (typeof value === 'string') return JSON.stringify(value)
    if (typeof value === 'function') return `ƒ ${value.name || '()'}`
    if (typeof value === 'bigint') return `${value}n`
    if (value === null || typeof value !== 'object') return String(value)
    if (value instanceof Error) return `${value.name}: ${value.message}`
    if (value instanceof Date) return value.toISOString()
    if (value instanceof Promise) return 'Promise'
    if (seen.has(value)) return '↻'
    if (depth >= MAX_DEPTH) return Array.isArray(value) ? '[…]' : '{…}'
    seen.add(value)
    const inner = item => format(item, depth + 1, seen)
    let text
    if (Array.isArray(value)) text = `[${value.slice(0, 50).map(inner).join(', ')}]`
    else if (value instanceof Set) text = `Set [${[...value].map(inner).join(', ')}]`
    else if (value instanceof Map) text = `Map {${[...value].map(([k, v]) => `${inner(k)} → ${inner(v)}`).join(', ')}}`
    else
      text = `{${Object.keys(value)
        .slice(0, 50)
        .map(key => `${key}: ${inner(value[key])}`)
        .join(', ')}}`
    seen.delete(value)
    return text
  }

  const safe = value => {
    try {
      const text = format(value)
      return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text
    } catch (error) {
      return `помилка: ${error.message}`
    }
  }

  function kindOf(value) {
    if (computeds.has(value)) return 'computed'
    if (Vue.isRef(value)) return 'ref'
    if (Vue.isReactive(value)) return 'reactive'
    return typeof value === 'function' ? 'function' : 'plain'
  }

  function declare(name, read) {
    let initial = ''
    try {
      initial = safe(read())
    } catch (error) {
      initial = `помилка: ${error.message}`
    }
    variables.set(name, { read, initial })
  }

  /** Runs one call of a watcher, attributing what it logs to the watcher's own line. */
  function track(watcher, from, to, run) {
    const call = { from, to, logs: [] }
    watcher.count++
    watcher.calls.push(call)
    if (watcher.calls.length > MAX_CALLS) watcher.calls.shift()
    const before = { line, activeCall }
    line = watcher.line
    activeCall = call
    schedule()
    try {
      return run()
    } finally {
      line = before.line
      activeCall = before.activeCall
    }
  }

  function register(kind) {
    const watcher = { kind, line, count: 0, calls: [] }
    watchers.push(watcher)
    return watcher
  }

  const describe = error => (error instanceof Error ? `${error.name}: ${error.message}` : safe(error))

  function reportAt(at, error) {
    const text = describe(error)
    // A computed that keeps failing would otherwise report the same thing on every read.
    if (!records.some(item => item.kind === 'error' && item.line === at && item.text === text))
      record('error', at, text)
  }

  /** The same function, reporting what it throws beside the line it was set up on. */
  const reporting = (at, run, onFailure = () => {}) =>
    typeof run !== 'function'
      ? run
      : (...args) => {
          const fail = error => {
            reportAt(at, error)
            onFailure(error)
          }
          try {
            const result = run(...args)
            if (result instanceof Promise) result.catch(fail)
            return result
          } catch (error) {
            fail(error)
            throw error
          }
        }

  const trackedVue = {
    computed: (source, options) => {
      const at = line
      let result
      const getter = typeof source === 'function' ? source : source.get
      const get = reporting(
        at,
        (...args) => {
          const value = getter(...args)
          failed.delete(result)
          return value
        },
        error => failed.set(result, `помилка: ${describe(error)}`),
      )
      result = Vue.computed(typeof source === 'function' ? get : { get, set: reporting(at, source.set) }, options)
      computeds.add(result)
      return result
    },
    watch: (source, callback, options) => {
      const watcher = register('watch')
      let isFirst = true
      const reported = reporting(watcher.line, callback)
      return Vue.watch(
        Array.isArray(source) ? source.map(item => reporting(watcher.line, item)) : reporting(watcher.line, source),
        (value, old, onCleanup) => {
          // With `immediate` the first call has no old value to show.
          // A deep watcher gets the same object twice: its old state is gone, so only the new one is shown.
          const isSameObject = old === value && value !== null && typeof value === 'object'
          const from = (isFirst && options?.immediate) || isSameObject ? '' : safe(old)
          isFirst = false
          return track(watcher, from, safe(value), () => reported(value, old, onCleanup))
        },
        options,
      )
    },
    watchEffect: (effect, options) => {
      const watcher = register('watchEffect')
      const reported = reporting(watcher.line, effect)
      return Vue.watchEffect(onCleanup => track(watcher, '', '', () => reported(onCleanup)), options)
    },
  }

  function flush() {
    flushing = false
    const state = [...variables].map(([name, { read, initial }]) => {
      try {
        const value = read()
        return { name, kind: kindOf(value), initial, text: safe(value) }
      } catch (error) {
        return { name, kind: 'plain', initial, text: `помилка: ${error.message}` }
      }
    })
    send({ type: 'output', output: { records, variables: state, watchers } })
  }

  function schedule() {
    if (flushing) return
    flushing = true
    setTimeout(flush, FLUSH_DELAY)
  }

  function record(kind, at, text) {
    if (records.length < MAX_RECORDS) records.push({ kind, line: at, text })
    schedule()
  }

  const fail = error => reportAt(line, error)
  const log = (...values) => {
    const text = values.map(v => (typeof v === 'string' ? v : safe(v))).join(' ')
    activeCall?.logs.push(text)
    record('log', line, text)
  }
  const scope = {
    __at: at => void (line = at),
    __v: (at, value) => {
      record('value', at, safe(value))
      return value
    },
    __d: declare,
    console: { log, info: log, warn: log, error: log, debug: log, table: log },
  }
  for (const name of VUE_NAMES) scope[name] = trackedVue[name] ?? Vue[name]

  self.onunhandledrejection = event => {
    event.preventDefault()
    fail(event.reason)
  }
  self.onerror = message => {
    record('error', line, String(message))
    return true
  }

  self.onmessage = async ({ data }) => {
    self.onmessage = null
    const waiting = setTimeout(() => {
      flush()
      send({ type: 'waiting' })
    }, WAITING_AFTER)
    try {
      const AsyncFunction = (async () => {}).constructor
      // A scope of its own inside the parameters, so the code may declare any name, `ref` included.
      const run = new AsyncFunction(...Object.keys(scope), `{\n${data.code}\n}`)
      await run(...Object.values(scope))
    } catch (error) {
      fail(error)
    }
    clearTimeout(waiting)
    // Watchers run after the code; give them a moment before the first report.
    setTimeout(() => {
      flush()
      send({ type: 'settled' })
    }, FLUSH_DELAY)
  }
})()
