import { syntaxProblemOfScript } from '../../../../../../../../shared/lib/js-analysis'
import { actionToCode, lacksVariable, type CodeContext } from '../../../actions'
import { clickEventOf } from '../../../componentBehaviors'
import { ClickEvent, EventName } from '../../../enums'
import { actionsOf } from '../../../events'
import type { UiNode } from '../../../types'
import { json, within, type ProgramContext } from './context'

/** Only the event that has a value declares it, so it does not hide a repeat's name elsewhere. */
function givenBy(node: UiNode, event: EventName): string {
  if (event === EventName.Change) return 'const value = __args.value'
  const isRow = event === EventName.Click && clickEventOf(node.type) === ClickEvent.Row
  return isRow ? 'const item = __args.item' : 'const $event = undefined'
}

/** What an event does, as the statements of one function. */
export function handler(context: ProgramContext, node: UiNode, event: EventName): string | null {
  const actions = actionsOf(node.events, event).filter(action => !lacksVariable(action))
  if (!actions.length) return null
  const code: CodeContext = {
    helpers: context.helpers,
    usage: { router: false, messages: false },
    resetFormCall: context.formKey ? `__resetForm(${context.formKey})` : undefined,
  }
  const statements = actions
    .map(action => actionToCode(action, code))
    .filter(Boolean)
    .join('\n')
  const problem = syntaxProblemOfScript(statements, true)
  if (problem) {
    context.problems.push({ nodeId: node.id, message: `${event}: ${problem}` })
    return null
  }
  return `${json(event)}: __args => __try(${json(node.id)}, () => { ${within(context, `{ ${givenBy(node, event)}\n${statements}\n }`)} })`
}
