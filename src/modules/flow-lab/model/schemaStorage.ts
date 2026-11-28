import { DEFAULT_FUNCTIONS } from '../formula'
import { demoSchema } from './demoSchema'
import type { FlowSchema } from './schema'
import { validateSchema } from './validate'

const STORAGE_KEY = 'flow-lab:schema'

/** The saved schema, or the demo when there is none or it can no longer be used. */
export function loadSchema(): FlowSchema {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return (saved && validateSchema(JSON.parse(saved), DEFAULT_FUNCTIONS).schema) || demoSchema()
  } catch {
    return demoSchema()
  }
}

export function saveSchema(schema: FlowSchema): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(schema))
  } catch {
    // Storage can be full or blocked; the page keeps working with what it has in memory.
  }
}
