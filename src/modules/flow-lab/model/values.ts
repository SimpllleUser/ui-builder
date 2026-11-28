/** Values of a flow are plain JSON; these helpers also work on reactive proxies. */
export const cloneValue = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T))

export const sameValue = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second)

export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') Object.values(value).forEach(deepFreeze)
  return Object.freeze(value)
}

const MAX_DECIMALS = 4

/** A value in one short line, for block headers and the journal. */
export function formatValue(value: unknown): string {
  if (value === undefined) return '—'
  if (typeof value === 'number') return String(Number(value.toFixed(MAX_DECIMALS)))
  if (Array.isArray(value)) return `[${value.length}]`
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).length}}`
  return JSON.stringify(value)
}
