/* How a value reads. The runner files are plain JavaScript shipped as text and joined into one worker script. */
const MAX_TEXT = 300
const MAX_DEPTH = 4
const MAX_ITEMS = 50

/** Computeds whose last evaluation threw: reading them again would quietly give the old value. */
const failed = new WeakMap()

const describeError = error => (error instanceof Error ? `${error.name}: ${error.message}` : safe(error))
const failureText = error => `помилка: ${describeError(error)}`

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
  if (Array.isArray(value)) text = `[${value.slice(0, MAX_ITEMS).map(inner).join(', ')}]`
  else if (value instanceof Set) text = `Set [${[...value].map(inner).join(', ')}]`
  else if (value instanceof Map) text = `Map {${[...value].map(([k, v]) => `${inner(k)} → ${inner(v)}`).join(', ')}}`
  else
    text = `{${Object.keys(value)
      .slice(0, MAX_ITEMS)
      .map(key => `${key}: ${inner(value[key])}`)
      .join(', ')}}`
  seen.delete(value)
  return text
}

function safe(value) {
  try {
    const text = format(value)
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text
  } catch (error) {
    return failureText(error)
  }
}
