import {
  declarationsOf,
  syntaxProblemOfExpression,
  syntaxProblemOfScript,
} from '../../../../../../../../shared/lib/js-analysis'
import { behaviorOf } from '../../../componentBehaviors'
import { OUTLET_NODE_TYPE, TEXT_NODE_TYPE } from '../../../constants'
import { BranchKind, EventName } from '../../../enums'
import { isForm } from '../../../forms'
import { loopNames } from '../../scope'
import type { UiNode } from '../../../types'
import { json, nextName, scopeOf, within, type ProgramContext, scriptSection } from './context'
import { binding, expression } from './expressions'
import { handler } from './handlers'

/** The object that describes one element: what it reads, writes and does. */
function description(context: ProgramContext, node: UiNode, key: string, around: string[]): string {
  const parts: string[] = around.length ? [`around: [${around.join(', ')}]`] : []
  if (node.type === TEXT_NODE_TYPE) parts.push(`text: ${binding(context, node, node.name)}`)
  const bound = Object.entries(node.props).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].includes('{{'),
  )
  if (bound.length)
    parts.push(`props: { ${bound.map(([name, text]) => `${json(name)}: ${binding(context, node, text)}`).join(', ')} }`)
  if (node.vShow?.trim()) parts.push(`show: ${expression(context, node, node.vShow)}`)
  const model = node.model?.trim()
  if (model && !syntaxProblemOfExpression(model)) {
    parts.push(`model: ${expression(context, node, model)}`)
    const write = within(context, `{ const __next = __value\n${model} = __next }`)
    parts.push(`setModel: __value => __try(${json(node.id)}, () => { ${write} })`)
  }
  const handlers = Object.values(EventName).flatMap(event => handler(context, node, event) ?? [])
  if (handlers.length) parts.push(`on: { ${handlers.join(', ')} }`)
  return `{ id: ${json(node.id)}, key: ${key}, ${parts.join(', ')} }`
}

/** The context inside an element with a script, and the statement that runs that script once for each copy. */
function withScript(context: ProgramContext, node: UiNode, keyName: string) {
  const script = node.script?.trim() ?? ''
  if (!script) return { inner: context, setup: '' }
  const problem = syntaxProblemOfScript(script)
  if (problem) {
    context.problems.push({ nodeId: node.id, message: `Code of “${node.name}”: ${problem}` })
    return { inner: context, setup: '' }
  }
  const layer = nextName(context, 'c')
  const names = declarationsOf(script).map(item => item.name)
  // The repeat names come from holders that follow the list.
  const run = context.holders.reduceRight(
    (code, holder) => `with (${holder}) { ${code} }`,
    `{ ${scriptSection(script, node.id, node.id, `'element:' + ${keyName}`)}\n; return ${scopeOf(names)} }`,
  )
  const setup = `const ${layer} = __instance(${keyName}, ${json(node.id)}, () => { ${run} })\n`
  return { inner: { ...context, layers: [...context.layers, layer] }, setup }
}

/** Where the items of a table come from. */
const itemsOf = (context: ProgramContext, node: UiNode) =>
  typeof node.props.items === 'string' && node.props.items.includes('{{')
    ? `(${binding(context, node, node.props.items)})()`
    : json(node.props.items ?? [])

/** A slot drawn once per row, such as a table cell. */
function rowSlot(context: ProgramContext, node: UiNode, keyName: string, slot: string, nodes: UiNode[]): string {
  const holder = nextName(context, 'h')
  const layer = nextName(context, 'l')
  const column = slot.slice(slot.indexOf('.') + 1)
  const row = {
    ...context,
    key: '__rowKey',
    layers: [...context.layers, layer],
    holders: [...context.holders, holder],
  }
  return `__node.rows[${json(slot)}] = __each(${itemsOf(context, node)}).map(([__row, __at]) => {
  const __rowKey = ${keyName} + ':' + ${json(slot)} + ':' + __at
  const ${holder} = __holder(__rowKey, { item: __row, value: __row?.[${json(column)}], index: __at })
  const ${layer} = ${holder}
  return { item: __plain(__row), nodes: ${list(row, nodes)} }
})`
}

function slotParts(context: ProgramContext, node: UiNode, keyName: string): string[] {
  const behavior = behaviorOf(node.type)
  return Object.entries(node.slots)
    .filter(([, nodes]) => nodes.length)
    .map(([slot, nodes]) =>
      behavior.slotParams?.(slot)?.length
        ? rowSlot(context, node, keyName, slot, nodes)
        : `__node.slots[${json(slot)}] = ${list(context, nodes)}`,
    )
}

/**
 * Writes statements that push one element (with its children and slots) into `__out`. `around` is the code that
 * decided it is there: conditions and the repeated list.
 */
export function element(context: ProgramContext, node: UiNode, around: string[] = []): string {
  const own = `${context.key} + '/' + ${json(node.id)}`
  const keyName = nextName(context, 'k')
  const formKey = isForm(node) ? keyName : context.formKey
  const { inner, setup } = withScript({ ...context, key: keyName, formKey }, node, keyName)
  const parts = [`const __node = __element(${description(inner, node, keyName, around)})`]
  if (node.type === OUTLET_NODE_TYPE) parts.push('__node.page = __outlet()')
  if (node.children.length) parts.push(`__node.children = ${list(inner, node.children)}`)
  parts.push(...slotParts(inner, node, keyName))
  return `const ${keyName} = ${own}\n${setup}${parts.join('\n')}\n__out.push(__node)`
}

/** An element, once for each item when it is repeated. `condition` is checked for every copy. */
function repeated(context: ProgramContext, node: UiNode, condition: string | null, around: string[]): string {
  const source = node.vFor?.trim()
  if (!source) return element(context, node, around)
  const { item, index } = loopNames(node)
  const holder = nextName(context, 'h')
  const layer = nextName(context, 'l')
  const copyKey = nextName(context, 'r')
  const inner: ProgramContext = {
    ...context,
    key: copyKey,
    layers: [...context.layers, layer],
    holders: [...context.holders, holder],
  }
  const keyCode = node.loop?.key?.trim()
  const key = keyCode ? `(${expression(inner, node, keyCode)})()` : '__index'
  const list = expression(context, node, source)
  const perCopy = condition?.replace('__LAYER__', layer)
  const deciding = [...around, list, ...(perCopy ? [`() => ${perCopy}`] : [])]
  return `for (const [__item, __index] of __each((${list})())) {
  const ${item} = __item, ${index} = __index
  const ${layer} = { ${item}: __item, ${index}: __index }
  const ${copyKey} = ${context.key} + '#' + __copyKey(${keyCode ? `(() => { with (${layer}) { return ${key} } })()` : '__index'}, __index)
  const ${holder} = __holder(${copyKey} + ${json(node.id)}, ${layer})
  ${perCopy ? `if (!(${perCopy})) continue\n` : ''}${element(inner, node, deciding)}
}`
}

/** A list of sibling elements, with their `v-if` chains and repeats. */
export function list(context: ProgramContext, nodes: UiNode[]): string {
  /** The conditions of the chain so far: an `else` is there because of all of them. */
  let chain: string[] = []
  const statements = nodes.map(node => {
    const condition = node.vIf?.trim()
    if (node.branch) {
      const own = node.branch === BranchKind.Else || !condition ? null : expression(context, node, condition)
      if (own) chain = [...chain, own]
      return `if (!__chain) { if (${own ? `(${own})()` : 'true'}) { __chain = true\n${repeated(context, node, null, chain)} } }`
    }
    chain = []
    if (!condition) return `{ __chain = false\n${repeated(context, node, null, [])} }`
    if (node.vFor?.trim()) {
      // The condition sees each copy: it is written with the copy's layer in reach.
      const layer = `__l${context.serial.next + 1}`
      const perCopy: ProgramContext = { ...context, layers: [...context.layers, layer] }
      return `{ __chain = false\n${repeated(context, node, `(${expression(perCopy, node, condition)})()`, [])} }`
    }
    const own = expression(context, node, condition)
    chain = [own]
    return `{ __chain = !!(${own})()\nif (__chain) { ${repeated(context, node, null, chain)} } }`
  })
  return `(() => { const __out = []; let __chain = false\n${statements.join('\n')}\nreturn __out })()`
}
