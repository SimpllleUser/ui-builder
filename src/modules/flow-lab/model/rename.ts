import { renamePathRoot, renameReferences } from '../formula'
import { EntityKind, TriggerKind, type FlowEntity, type FlowSchema } from './schema'

function followRename(entity: FlowEntity, from: string, to: string): FlowEntity {
  if (entity.kind === EntityKind.Computation) return { ...entity, formula: renameReferences(entity.formula, from, to) }
  if (entity.kind !== EntityKind.Action) return entity
  const { trigger } = entity
  return {
    ...entity,
    trigger:
      trigger.kind === TriggerKind.Change ? { ...trigger, path: renamePathRoot(trigger.path, from, to) } : trigger,
    steps: entity.steps.map(({ target, expression }) => ({
      target: renamePathRoot(target, from, to),
      expression: renameReferences(expression, from, to),
    })),
  }
}

/** The schema with the entity renamed and every reference to it updated. */
export function renameEntity(schema: FlowSchema, from: string, to: string): FlowSchema {
  if (from === to) return schema
  // Actions are not data, so nothing refers to them; a formula may even hold data of the same name.
  const isReferable = schema.entities.some(entity => entity.name === from && entity.kind !== EntityKind.Action)
  return {
    entities: schema.entities.map(entity => {
      const updated = isReferable ? followRename(entity, from, to) : entity
      return entity.name === from ? { ...updated, name: to } : updated
    }),
  }
}

/**
 * Renames between two schemas, new name by old. A rename keeps the entity's place and kind, which also
 * recognises it after undo, redo or editing the schema by hand.
 */
export function detectRenames(previous: FlowSchema, next: FlowSchema): Map<string, string> {
  const renames = new Map<string, string>()
  if (previous.entities.length !== next.entities.length) return renames
  const had = new Set(previous.entities.map(entity => entity.name))
  const has = new Set(next.entities.map(entity => entity.name))
  previous.entities.forEach(({ name, kind }, index) => {
    const now = next.entities[index]
    if (now.kind === kind && !has.has(name) && !had.has(now.name)) renames.set(name, now.name)
  })
  return renames
}
