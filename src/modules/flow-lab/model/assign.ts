import { evaluate, parseFormula, readPath, type FunctionRegistry, type Scope } from '../formula'
import { SourceKind, type AssignStep, type SourceEntity } from './schema'
import { cloneValue } from './values'

export interface Assignment {
  before: unknown
  after: unknown
}

interface AssignContext {
  state: Scope
  scope: Scope
  sources: ReadonlyMap<string, SourceEntity>
  registry: FunctionRegistry
}

/** Runs one `SET target ← expression`. Throws, changing nothing, when it cannot. */
export function assign({ target, expression }: AssignStep, context: AssignContext): Assignment {
  const path = target.split('.')
  const source = context.sources.get(path[0])
  if (!source) throw new Error(`«${path[0]}» не є джерелом даних.`)
  const value = cloneValue(evaluate(parseFormula(expression, context.registry), context.scope, context.registry))
  const isRoot = path.length === 1
  if (isRoot && source.source === SourceKind.Reactive && (value === null || typeof value !== 'object'))
    throw new Error(`«${target}» — reactive, йому потрібен об’єкт.`)

  const parent = isRoot ? context.state : readPath(context.state, path.slice(0, -1))
  if (parent === null || typeof parent !== 'object') throw new Error(`Немає куди записати «${target}».`)
  const record = parent as Scope
  const key = path[path.length - 1]
  const before = cloneValue(Object.hasOwn(record, key) ? record[key] : undefined)
  record[key] = value
  return { before, after: cloneValue(value) }
}
