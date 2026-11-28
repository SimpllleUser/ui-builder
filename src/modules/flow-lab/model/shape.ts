import { EntityKind, isRecord, SourceKind, TriggerKind } from './schema'

const isOneOf = (values: object, value: unknown) => Object.values(values).includes(value)

function triggerProblem(trigger: unknown): string | null {
  if (!isRecord(trigger) || !isOneOf(TriggerKind, trigger.kind)) return 'Невідомий тип запуску.'
  if (trigger.kind === TriggerKind.Manual) return null
  if (typeof trigger.path !== 'string') return 'Реакція потребує path.'
  const isDelay = trigger.debounceMs === undefined || typeof trigger.debounceMs === 'number'
  return isDelay ? null : 'debounceMs має бути числом.'
}

const isStep = (step: unknown) =>
  isRecord(step) && typeof step.target === 'string' && typeof step.expression === 'string'

const KIND_PROBLEMS: Record<EntityKind, (entity: Record<string, unknown>) => string | null> = {
  [EntityKind.Constant]: entity => (entity.value === undefined ? 'Константа потребує value.' : null),
  [EntityKind.Source]: entity => {
    if (!isOneOf(SourceKind, entity.source)) return 'source має бути "ref" або "reactive".'
    if (entity.value === undefined) return 'Джерело потребує value.'
    const needsObject = entity.source === SourceKind.Reactive
    return needsObject && (entity.value === null || typeof entity.value !== 'object')
      ? 'reactive приймає лише об’єкт або список.'
      : null
  },
  [EntityKind.Computation]: entity => (typeof entity.formula === 'string' ? null : 'Обчислення потребує formula.'),
  [EntityKind.Action]: entity =>
    Array.isArray(entity.steps) && entity.steps.every(isStep)
      ? triggerProblem(entity.trigger)
      : 'steps — список { target, expression }.',
}

/** Why a value from outside is not an entity, or null when its fields have the right types. */
export function entityShapeProblem(entity: unknown): string | null {
  if (!isRecord(entity) || typeof entity.name !== 'string') return 'Кожна сутність потребує name.'
  if (!isOneOf(EntityKind, entity.kind)) return `Невідомий тип сутності «${String(entity.kind)}».`
  return KIND_PROBLEMS[entity.kind as EntityKind](entity)
}
