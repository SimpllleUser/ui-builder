/* Runs the code and sends what it produced back to the sandbox. */
const MAX_RECORDS = 500
/** Errors have room of their own: a loop full of values must not hide what broke. */
const MAX_ERRORS = 50
const FLUSH_DELAY = 30
/** Shorter than the sandbox's time limit, which is for a thread that cannot answer at all. */
const WAITING_AFTER = 1200
// The same list as `VUE_API` of js-analysis; this file is shipped as text and cannot import it.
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
let flushing = false

function flush() {
  flushing = false
  checkpoint()
  send({ type: 'output', output: { records, variables: variableStates(), watchers: watcherStates(), timeline } })
}

function schedule() {
  if (flushing) return
  flushing = true
  setTimeout(flush, FLUSH_DELAY)
}

const hasRoom = kind => {
  const isError = kind === 'error'
  return records.filter(item => (item.kind === 'error') === isError).length < (isError ? MAX_ERRORS : MAX_RECORDS)
}
let isFull = false

function record(kind, at, text) {
  if (hasRoom(kind)) records.push({ kind, line: at, text })
  else if (kind !== 'error') isFull = true
  schedule()
}

const fail = error => reportAt(line, error)
const log = (...values) => {
  const text = values.map(v => (typeof v === 'string' ? v : safe(v))).join(' ')
  activeCall?.logs.push(text)
  record('log', line, text)
}
const value = (at, result) => {
  // Once full, a long loop is not slowed down by formatting what will be dropped.
  if (!isFull) record('value', at, safe(result))
  return result
}

const scope = {
  /** Called before every statement. */
  __at: at => {
    checkpoint()
    line = at
  },
  __v: value,
  /** For a call: returning nothing is the normal case and not worth showing. */
  __c: (at, result) => (result === undefined ? result : value(at, result)),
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
  checkpoint()
  // Watchers run after the code; give them a moment before the first report.
  setTimeout(() => {
    flush()
    send({ type: 'settled' })
  }, FLUSH_DELAY)
}
