import { freeNamesOf } from '../../../../../../../shared/lib/js-analysis'
import { actionReferences } from '../../actions'
import { TEXT_NODE_TYPE } from '../../constants'
import { ActionType } from '../../enums'
import { eventEntries } from '../../events'
import { childNodes } from '../../treeUtils'
import type { UiNode } from '../../types'

const BINDING = /\{\{\s*([^{}]+?)\s*\}\}/g

/** Names the code of one element refers to. Its directives belong to whoever uses it, so they can be left out. */
function namesOfElement(node: UiNode, withDirectives: boolean): string[] {
  const expressions = [
    node.model,
    ...(withDirectives ? [node.vIf, node.vShow, node.vFor, node.loop?.key] : []),
    ...(node.type === TEXT_NODE_TYPE ? [...node.name.matchAll(BINDING)].map(match => match[1]) : []),
    ...Object.values(node.props).flatMap(value =>
      typeof value === 'string' ? [...value.matchAll(BINDING)].map(match => match[1]) : [],
    ),
  ]
  const actions = eventEntries(node.events).flatMap(([, list]) => list)
  const statements = actions.flatMap(action => (action.type === ActionType.Run ? [action.code] : []))
  const written = actions.flatMap(action => {
    const { variable, text } = actionReferences(action)
    return [...(variable ? [variable] : []), ...[...(text ?? '').matchAll(BINDING)].map(match => match[1])]
  })
  return [
    ...[...expressions, ...written].flatMap(text => (text?.trim() ? freeNamesOf(`(${text}\n)`) : [])),
    ...[...statements, node.script ?? ''].flatMap(freeNamesOf),
  ]
}

export const namesOfTree = (root: UiNode, isFileRoot: boolean): Set<string> =>
  new Set([...namesOfElement(root, !isFileRoot), ...childNodes(root).flatMap(child => [...namesOfTree(child, false)])])
