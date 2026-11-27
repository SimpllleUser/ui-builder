import { renameEntity } from './rename'
import {
  EntityKind,
  SourceKind,
  TriggerKind,
  type AssignStep,
  type FlowEntity,
  type FlowSchema,
  type Trigger,
  type ValueEntity,
} from './schema'

export enum PatchKind {
  AddEntity = 'addEntity',
  SetFormula = 'setFormula',
  SetAction = 'setAction',
  AddValue = 'addValue',
  UpdateValue = 'updateValue',
  RemoveEntity = 'removeEntity',
  Rename = 'rename',
  ReplaceSchema = 'replaceSchema',
}

export type FlowPatch =
  | { kind: PatchKind.AddEntity; entity: EntityKind }
  | { kind: PatchKind.SetFormula; name: string; formula: string }
  | { kind: PatchKind.SetAction; name: string; trigger: Trigger; steps: AssignStep[] }
  | { kind: PatchKind.Rename; name: string; to: string }
  | { kind: PatchKind.AddValue; entity: ValueEntity }
  /** `name` is the current one; a different name in `entity` renames it. */
  | { kind: PatchKind.UpdateValue; name: string; entity: ValueEntity }
  | { kind: PatchKind.RemoveEntity; name: string }
  /** Anything at all; validation decides whether it is a schema. */
  | { kind: PatchKind.ReplaceSchema; schema: unknown }

const BLANK: Record<EntityKind, (name: string) => FlowEntity> = {
  [EntityKind.Constant]: name => ({ kind: EntityKind.Constant, name, value: 0 }),
  [EntityKind.Source]: name => ({ kind: EntityKind.Source, name, source: SourceKind.Ref, value: 0 }),
  [EntityKind.Computation]: name => ({ kind: EntityKind.Computation, name, formula: '= 0' }),
  [EntityKind.Action]: name => ({ kind: EntityKind.Action, name, trigger: { kind: TriggerKind.Manual }, steps: [] }),
}

function freeName(schema: FlowSchema, base: string): string {
  const taken = new Set(schema.entities.map(entity => entity.name))
  let index = 1
  while (taken.has(`${base}${index}`)) index++
  return `${base}${index}`
}

/** The schema as it would be after the patch. Not yet validated. */
export function applyPatch(schema: FlowSchema, patch: FlowPatch): unknown {
  switch (patch.kind) {
    case PatchKind.AddEntity:
      return { entities: [...schema.entities, BLANK[patch.entity](freeName(schema, patch.entity))] }
    case PatchKind.SetFormula:
      return {
        entities: schema.entities.map(entity =>
          entity.kind === EntityKind.Computation && entity.name === patch.name
            ? { ...entity, formula: patch.formula }
            : entity,
        ),
      }
    case PatchKind.SetAction:
      return {
        entities: schema.entities.map(entity =>
          entity.kind === EntityKind.Action && entity.name === patch.name
            ? { ...entity, trigger: patch.trigger, steps: patch.steps }
            : entity,
        ),
      }
    case PatchKind.AddValue:
      return { entities: [...schema.entities, patch.entity] }
    case PatchKind.UpdateValue: {
      const renamed = renameEntity(schema, patch.name, patch.entity.name)
      return {
        entities: renamed.entities.map(entity => (entity.name === patch.entity.name ? patch.entity : entity)),
      }
    }
    case PatchKind.Rename:
      return renameEntity(schema, patch.name, patch.to)
    case PatchKind.RemoveEntity:
      return { entities: schema.entities.filter(entity => entity.name !== patch.name) }
    case PatchKind.ReplaceSchema:
      return patch.schema
  }
}
