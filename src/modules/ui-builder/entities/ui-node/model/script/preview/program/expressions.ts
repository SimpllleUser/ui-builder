import { syntaxProblemOfExpression } from '../../../../../../../../shared/lib/js-analysis'
import type { UiNode } from '../../../types'
import { bindText } from '../../../vueBindings'
import { json, within, type ProgramContext } from './context'

/** A function of one expression that reports what it throws beside the element. */
export function expression(context: ProgramContext, node: UiNode, text: string): string {
  const problem = syntaxProblemOfExpression(text)
  if (problem) {
    context.problems.push({ nodeId: node.id, message: `${text}: ${problem}` })
    return '() => undefined'
  }
  return `() => __try(${json(node.id)}, () => { ${within(context, `return (${text}\n)`)} })`
}

/** The value of a text with `{{ }}`: alone it keeps its type, mixed it is a string. */
export function binding(context: ProgramContext, node: UiNode, text: string): string {
  const bound = bindText(text, inside => inside.trim())
  // Without `{{ }}` it is words, not code.
  return bound.dynamic ? expression(context, node, bound.code) : `() => ${json(bound.code)}`
}
