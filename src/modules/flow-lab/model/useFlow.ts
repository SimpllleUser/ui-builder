import { computed, onScopeDispose, reactive, ref, shallowRef } from 'vue'
import { DEFAULT_FUNCTIONS, SymbolKind, type FormulaSymbol, type FunctionRegistry, type Scope } from '../formula'
import { assign } from './assign'
import { createHistory } from './history'
import { createIdentity } from './identity'
import { useJournal } from './journal'
import { applyPatch, type FlowPatch } from './patches'
import { startReactions } from './reactions'
import { detectRenames } from './rename'
import { createRuntime, type Runtime } from './runtime'
import { EntityKind, entitiesOf, type FlowEntity, type FlowSchema } from './schema'
import { validateSchema, type SchemaIssue } from './validate'
import { cloneValue, sameValue } from './values'

interface FlowOptions {
  registry?: FunctionRegistry
  /** Called with every accepted schema; where it is kept is up to the host. */
  onSave?: (schema: FlowSchema) => void
}

/** The engine: schema → state, computations, actions, journal and snapshots. Knows nothing about the UI. */
export function useFlow(initial: FlowSchema, { registry = DEFAULT_FUNCTIONS, onSave }: FlowOptions = {}) {
  const schema = shallowRef(initial)
  /** Current values of the data sources, the same shape as a project's state. */
  const state = reactive<Scope>({})
  const runtime = shallowRef<Runtime>({ scope: {}, results: {} })
  const journal = useJournal()
  /** Changes of the schema only: what actions assigned is not undone. */
  const history = createHistory<FlowSchema>()
  /** How many times each computation has changed, so the UI can highlight it. */
  const changes = ref<Record<string, number>>({})
  const actionErrors = ref<Record<string, string>>({})
  let snapshot: Record<string, string> = {}
  let stopReactions = () => {}
  const seenByReactions = new Map<string, string>()
  const identity = createIdentity()

  const takeSnapshot = () =>
    Object.fromEntries(
      Object.entries(runtime.value.results).map(([name, result]) => [name, JSON.stringify(result.value)]),
    )

  const markChanges = () => {
    const next = takeSnapshot()
    for (const [name, value] of Object.entries(next))
      if (name in snapshot && snapshot[name] !== value) changes.value[name] = (changes.value[name] ?? 0) + 1
    snapshot = next
  }

  const run = (name: string) => {
    const action = entitiesOf(schema.value, EntityKind.Action).find(item => item.name === name)
    if (!action) return
    const sources = new Map(entitiesOf(schema.value, EntityKind.Source).map(item => [item.name, item]))
    delete actionErrors.value[name]
    // Steps run in order and each one sees what the steps before it changed.
    for (const [index, step] of action.steps.entries()) {
      try {
        const result = assign(step, { state, scope: runtime.value.scope, sources, registry })
        journal.record({ action: name, target: step.target, ...result })
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        actionErrors.value[name] = `Крок ${index + 1}: ${reason}`
        break
      }
    }
    markChanges()
  }

  /** Puts a schema to work. A source keeps its current value unless its starting value was changed. */
  const load = (next: FlowSchema, previous: FlowSchema | null) => {
    stopReactions()
    if (!previous) snapshot = {}
    const before = new Map(previous ? entitiesOf(previous, EntityKind.Source).map(item => [item.name, item]) : [])
    const sources = entitiesOf(next, EntityKind.Source)
    const renames = previous ? detectRenames(previous, next) : new Map<string, string>()
    identity.rename(renames)
    // A renamed source is the same source: it keeps its current value.
    for (const [from, to] of renames) {
      const source = before.get(from)
      if (!source) continue
      before.set(to, source)
      state[to] = state[from]
    }
    for (const name of Object.keys(state)) if (!sources.some(item => item.name === name)) delete state[name]
    for (const { name, value } of sources) {
      const old = before.get(name)
      if (!old || !sameValue(old.value, value)) state[name] = cloneValue(value)
    }
    schema.value = next
    runtime.value = createRuntime(next, state, registry)
    actionErrors.value = {}
    markChanges()
    stopReactions = startReactions(next, runtime.value.scope, seenByReactions, run)
  }

  /** Puts an already validated schema to work and has it saved. */
  const commit = (next: FlowSchema) => {
    load(next, schema.value)
    onSave?.(next)
  }

  /** What stands in the way of a patch; empty when it can be saved. */
  const check = (patch: FlowPatch): SchemaIssue[] => validateSchema(applyPatch(schema.value, patch), registry).issues

  const apply = (patch: FlowPatch): SchemaIssue[] => {
    const { schema: next, issues } = validateSchema(applyPatch(schema.value, patch), registry)
    if (!next) return issues
    if (!sameValue(next, schema.value)) history.record(schema.value)
    commit(next)
    return []
  }

  const undo = () => {
    const previous = history.undo(schema.value)
    if (previous) commit(previous)
  }
  const redo = () => {
    const next = history.redo(schema.value)
    if (next) commit(next)
  }

  /** Back to the starting values, as a fresh preview would be. */
  const reset = () => {
    journal.clear()
    changes.value = {}
    seenByReactions.clear()
    load(schema.value, null)
  }

  const valueOf = (entity: FlowEntity): unknown => {
    if (entity.kind === EntityKind.Constant) return entity.value
    if (entity.kind === EntityKind.Source) return state[entity.name]
    return runtime.value.results[entity.name]?.value.value
  }
  const errorOf = (entity: FlowEntity): string | undefined =>
    entity.kind === EntityKind.Action
      ? actionErrors.value[entity.name]
      : runtime.value.results[entity.name]?.value.error

  const symbols = computed<FormulaSymbol[]>(() =>
    schema.value.entities
      .filter(entity => entity.kind !== EntityKind.Action)
      .map(entity => ({
        name: entity.name,
        kind: entity.kind === EntityKind.Constant ? SymbolKind.Constant : SymbolKind.Data,
        value: valueOf(entity),
      })),
  )

  load(initial, null)
  onScopeDispose(() => stopReactions())

  return {
    schema,
    registry,
    symbols,
    keyOf: identity.keyOf,
    journal: journal.entries,
    changes,
    valueOf,
    errorOf,
    run,
    check,
    apply,
    undo,
    redo,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    reset,
  }
}

export type Flow = ReturnType<typeof useFlow>
