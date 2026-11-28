/** The whole screen is described by this schema. The UI draws it and changes it only through patches. */
export enum EntityKind {
  Constant = 'constant',
  Source = 'source',
  Computation = 'computation',
  Action = 'action',
}

export enum SourceKind {
  Reactive = 'reactive',
  Ref = 'ref',
}

export enum TriggerKind {
  Manual = 'manual',
  Change = 'change',
}

export interface ConstantEntity {
  kind: EntityKind.Constant
  name: string
  value: unknown
}

export interface SourceEntity {
  kind: EntityKind.Source
  name: string
  source: SourceKind
  value: unknown
}

export interface ComputationEntity {
  kind: EntityKind.Computation
  name: string
  formula: string
}

/** `SET target ← expression` */
export interface AssignStep {
  target: string
  expression: string
}

export type Trigger = { kind: TriggerKind.Manual } | { kind: TriggerKind.Change; path: string; debounceMs?: number }

export interface ActionEntity {
  kind: EntityKind.Action
  name: string
  trigger: Trigger
  steps: AssignStep[]
}

/** The entities that hold a value written in the schema. */
export type ValueEntity = ConstantEntity | SourceEntity

export type FlowEntity = ConstantEntity | SourceEntity | ComputationEntity | ActionEntity

export interface FlowSchema {
  entities: FlowEntity[]
}

export const entitiesOf = <K extends EntityKind>(schema: FlowSchema, kind: K) =>
  schema.entities.filter((entity): entity is Extract<FlowEntity, { kind: K }> => entity.kind === kind)

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
