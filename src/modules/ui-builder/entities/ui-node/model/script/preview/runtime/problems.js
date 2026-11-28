/* Errors and console output, with the script and line they come from. */
const MAX_PROBLEMS = 50
const MAX_LOGS = 100
/** A frame of the program in a stack, in the wording of the browsers that run it. */
const FRAME = /(?:<anonymous>|AsyncFunction|Function):(\d+):\d+/g

const problems = []
const logs = []
/** Grows with every new problem or line of output, so they are sent even when nothing on the page changed. */
const news = Vue.ref(0)
const tell = () => (news.value = Vue.toRaw(news).value + 1)

/** Where each script stands in the program, and how many lines the function around the program adds. */
let blocks = []
let headerLines = 0

/** Reads the `//#script` marks the program was written with. */
function readBlocks(code) {
  const found = []
  code.split('\n').forEach((text, index) => {
    const start = /^\/\/#script (\S+) (\S*)$/.exec(text)
    if (start) found.push({ script: start[1], nodeId: start[2], from: index + 2, to: Infinity })
    else if (text === '//#end' && found.length) found[found.length - 1].to = index
  })
  return found
}

const framesOf = error => [...String(error?.stack ?? '').matchAll(FRAME)].map(match => Number(match[1]))

/** The innermost line of a script in the error's stack, however deep inside functions it was thrown. */
function locate(error) {
  for (const frame of framesOf(error)) {
    const line = frame - headerLines
    const block = blocks.find(item => line >= item.from && line <= item.to)
    if (block) return { script: block.script, line: line - block.from + 1, nodeId: block.nodeId }
  }
  return null
}

/** `place` is the script and the line known beforehand, used when the stack says nothing. */
function report(nodeId, error, place = {}) {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  if (problems.length >= MAX_PROBLEMS) return
  const found = locate(error)
  const entry = { nodeId: found?.nodeId || nodeId, message, ...place }
  if (found) Object.assign(entry, { script: found.script, line: found.line })
  // Once only, so a problem found while drawing does not draw again for ever.
  const isSame = item =>
    item.message === message && item.nodeId === entry.nodeId && item.script === entry.script && item.line === entry.line
  if (problems.some(isSame)) return
  problems.push(entry)
  tell()
}

/** For a statement of a script: where it belongs is known when the program is written. */
const __reportFrom = (nodeId, script) => (error, line) => report(nodeId, error, { script, line })

function __try(nodeId, run) {
  try {
    const result = run()
    if (result instanceof Promise) result.catch(error => report(nodeId, error))
    return result
  } catch (error) {
    report(nodeId, error)
    return undefined
  }
}

const log = (...values) => {
  if (logs.length >= MAX_LOGS) return
  logs.push(values.map(v => (typeof v === 'string' ? v : (JSON.stringify(__plain(v)) ?? String(v)))).join(' '))
  tell()
}
self.console.log = self.console.info = self.console.warn = self.console.debug = log
// The production build only reports errors of watchers here.
self.console.error = error => report('', error)
self.onunhandledrejection = event => {
  event.preventDefault()
  report('', event.reason)
}
