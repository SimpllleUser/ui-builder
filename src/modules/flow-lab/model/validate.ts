import { variableNameError } from '../../ui-builder/entities/ui-node'
import { collectReferences, FORBIDDEN_NAMES, FormulaError, parseFormula, type FunctionRegistry } from '../formula'
import { findCycle } from './graph'
import { EntityKind, isRecord, TriggerKind, type ActionEntity, type FlowEntity, type FlowSchema } from './schema'
import { entityShapeProblem } from './shape'

/** The part of an action a problem is in. */
export enum IssueField {
  TriggerPath = 'triggerPath',
  Debounce = 'debounce',
  Target = 'target',
  Expression = 'expression',
}

export interface SchemaIssue {
  entity: string
  message: string
  /** Index of the step of an action. */
  step?: number
  field?: IssueField
  /** Where in the formula, for underlining. */
  start?: number
  end?: number
}

export interface Validation {
  /** Present only when there are no issues. */
  schema: FlowSchema | null
  issues: SchemaIssue[]
}

/** Words of the formula language that cannot name data. */
const LANGUAGE_WORDS: ReadonlySet<string> = new Set(['AND', 'OR', 'TRUE', 'FALSE'])

const NOT_ASSIGNABLE: Partial<Record<EntityKind, string>> = {
  [EntityKind.Constant]: 'константа заморожена',
  [EntityKind.Computation]: 'обчислення лише для читання',
  [EntityKind.Action]: 'це дія, а не дані',
}

type Kinds = ReadonlyMap<string, EntityKind>

const hasValue = (kind: EntityKind | undefined) => kind !== undefined && kind !== EntityKind.Action

function formulaIssue(entity: string, formula: string, kinds: Kinds, registry: FunctionRegistry): SchemaIssue | null {
  try {
    const unknown = collectReferences(parseFormula(formula, registry)).find(({ path }) => !hasValue(kinds.get(path[0])))
    if (!unknown) return null
    const { path, start, end } = unknown
    return { entity, message: `Невідоме посилання «${path[0]}».`, start, end }
  } catch (error) {
    if (!(error instanceof FormulaError)) throw error
    return { entity, message: error.message, start: error.start, end: error.end }
  }
}

const isSafePath = (path: string[]) => path.every(part => /^[\w$]+$/.test(part) && !FORBIDDEN_NAMES.has(part))

function watchedPathProblem(text: string, kinds: Kinds): string | null {
  if (!text) return 'Вкажіть шлях.'
  const path = text.split('.')
  if (!isSafePath(path)) return `Некоректний шлях «${text}».`
  return hasValue(kinds.get(path[0])) ? null : `ON CHANGE: невідоме посилання «${text}».`
}

function triggerIssues({ name: entity, trigger }: ActionEntity, kinds: Kinds): SchemaIssue[] {
  if (trigger.kind !== TriggerKind.Change) return []
  const issues: SchemaIssue[] = []
  const message = watchedPathProblem(trigger.path, kinds)
  if (message) issues.push({ entity, field: IssueField.TriggerPath, message })
  const delay = trigger.debounceMs
  if (delay !== undefined && !(Number.isFinite(delay) && delay >= 0))
    issues.push({ entity, field: IssueField.Debounce, message: 'debounce — невід’ємне число.' })
  return issues
}

function targetProblem(target: string, kinds: Kinds): string | null {
  if (!target) return 'Вкажіть ціль.'
  const path = target.split('.')
  if (!isSafePath(path)) return `Некоректна ціль «${target}».`
  const kind = kinds.get(path[0])
  if (!kind) return `Невідома ціль «${path[0]}».`
  const reason = NOT_ASSIGNABLE[kind]
  return reason ? `Не можна присвоїти «${target}»: ${reason}.` : null
}

function actionIssues(action: ActionEntity, kinds: Kinds, registry: FunctionRegistry): SchemaIssue[] {
  const entity = action.name
  const issues = triggerIssues(action, kinds)
  action.steps.forEach(({ target, expression }, step) => {
    const problem = targetProblem(target, kinds)
    if (problem) issues.push({ entity, step, field: IssueField.Target, message: problem })
    const issue = formulaIssue(entity, expression, kinds, registry)
    if (issue) issues.push({ ...issue, step, field: IssueField.Expression })
  })
  return issues
}

function nameProblem(name: string, seen: ReadonlySet<string>): string | null {
  if (seen.has(name)) return `Назва «${name}» вже зайнята.`
  if (LANGUAGE_WORDS.has(name)) return `«${name}» — слово мови формул.`
  // The builder's own rules, so every name here can later become a project variable.
  return variableNameError(name)
}

function entityIssues(entity: FlowEntity, kinds: Kinds, registry: FunctionRegistry): SchemaIssue[] {
  if (entity.kind === EntityKind.Action) return actionIssues(entity, kinds, registry)
  if (entity.kind !== EntityKind.Computation) return []
  const issue = formulaIssue(entity.name, entity.formula, kinds, registry)
  return issue ? [issue] : []
}

const rejected = (issues: SchemaIssue[]): Validation => ({ schema: null, issues })

/** The only way a schema gets in: shape, names, references, assignment targets and cycles. */
export function validateSchema(input: unknown, registry: FunctionRegistry): Validation {
  if (!isRecord(input) || !Array.isArray(input.entities))
    return rejected([{ entity: '', message: 'Схема має вигляд { "entities": [] }.' }])
  const shapeIssues = input.entities.flatMap((entity, index) => {
    const message = entityShapeProblem(entity)
    return message ? [{ entity: `#${index + 1}`, message }] : []
  })
  if (shapeIssues.length) return rejected(shapeIssues)

  const schema = input as unknown as FlowSchema
  const kinds: Kinds = new Map(schema.entities.map(entity => [entity.name, entity.kind]))
  const seen = new Set<string>()
  const issues = schema.entities.flatMap(entity => {
    const message = nameProblem(entity.name, seen)
    seen.add(entity.name)
    return [...(message ? [{ entity: entity.name, message }] : []), ...entityIssues(entity, kinds, registry)]
  })
  if (issues.length) return rejected(issues)

  const cycle = findCycle(schema, registry)
  return cycle
    ? rejected([{ entity: cycle[0], message: `Цикл залежностей: ${cycle.join(' → ')}.` }])
    : { schema, issues: [] }
}
