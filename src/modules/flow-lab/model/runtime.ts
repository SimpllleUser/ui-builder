import { computed, type ComputedRef } from 'vue'
import { evaluate, parseFormula, type FunctionRegistry, type Scope } from '../formula'
import { EntityKind, entitiesOf, type FlowSchema } from './schema'
import { cloneValue, deepFreeze } from './values'

export interface ComputationResult {
  value?: unknown
  error?: string
}

export interface Runtime {
  /** Every name a formula can read. */
  scope: Scope
  results: Record<string, ComputedRef<ComputationResult>>
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Each computation becomes a `computed`, so only those that read a changed value are worked out again. */
export function createRuntime(schema: FlowSchema, state: Scope, registry: FunctionRegistry): Runtime {
  const scope: Scope = {}
  const results: Runtime['results'] = {}
  const define = (name: string, get: () => unknown) => Object.defineProperty(scope, name, { enumerable: true, get })

  for (const { name, value } of entitiesOf(schema, EntityKind.Constant)) {
    const frozen = deepFreeze(cloneValue(value))
    define(name, () => frozen)
  }
  for (const { name } of entitiesOf(schema, EntityKind.Source)) define(name, () => state[name])
  for (const { name, formula } of entitiesOf(schema, EntityKind.Computation)) {
    const tree = parseFormula(formula, registry)
    const result = computed<ComputationResult>(() => {
      try {
        return { value: evaluate(tree, scope, registry) }
      } catch (error) {
        return { error: errorMessage(error) }
      }
    })
    results[name] = result
    define(name, () => {
      if (result.value.error) throw new Error(`Помилка в «${name}».`)
      return result.value.value
    })
  }
  return { scope, results }
}
