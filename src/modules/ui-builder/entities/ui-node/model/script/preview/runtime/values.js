/*
 * The worker runs a project's code after Vue's global build. These files are plain JavaScript, joined and shipped
 * as text. This one: limits, and copies of values that can leave the worker.
 */
const { computed, effectScope, nextTick, proxyRefs, shallowReactive, unref, watchEffect } = Vue
const MAX_COPIES = 500
const MAX_DEPTH = 8
const MAX_ITEMS = 1000

/** A copy that can leave the worker: refs unwrapped, functions dropped. */
function __plain(value, depth = 0, path = new Set()) {
  const raw = Vue.toRaw(unref(value))
  if (typeof raw === 'function' || typeof raw === 'symbol') return undefined
  if (typeof raw === 'bigint') return String(raw)
  if (raw === null || typeof raw !== 'object') return raw
  if (raw instanceof Date) return raw.toISOString()
  if (path.has(raw) || depth >= MAX_DEPTH) return undefined
  path.add(raw)
  let result
  if (Array.isArray(raw) || raw instanceof Set)
    result = [...value].slice(0, MAX_ITEMS).map(item => __plain(item, depth + 1, path))
  else if (raw instanceof Map)
    result = Object.fromEntries(
      [...value].slice(0, MAX_ITEMS).map(([k, v]) => [String(k), __plain(v, depth + 1, path)]),
    )
  else
    result = Object.fromEntries(
      Object.keys(raw)
        .slice(0, MAX_ITEMS)
        .map(key => [key, __plain(value[key], depth + 1, path)]),
    )
  path.delete(raw)
  return result
}
