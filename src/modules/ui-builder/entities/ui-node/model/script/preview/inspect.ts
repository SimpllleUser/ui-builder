/** Reading the page a run worked out: what a person would see on it and could do with it. */
import { behaviorOf } from '../../componentBehaviors'
import { TEXT_NODE_TYPE } from '../../constants'
import { isForm } from '../../forms'
import type { PreviewSnapshot } from '../../previewSnapshot'
import type { Page, UiNode } from '../../types'
import { checkRules } from '../../validationRules'
import { childNodes } from '../../treeUtils'
import { BranchKind } from '../../enums'
import type { ResolvedNode } from './protocol'

export type Elements = ReadonlyMap<string, UiNode>

/** One copy of an element as it is shown, with what it stands in. */
export interface Shown {
  resolved: ResolvedNode
  element: UiNode
  /** The form it is in, itself included. */
  form: Shown | null
  /** It or something around it is hidden with `v-show`. */
  isHidden: boolean
}

const inside = (resolved: ResolvedNode): ResolvedNode[] => [
  ...resolved.children,
  ...Object.values(resolved.slots ?? {}).flat(),
  ...Object.values(resolved.rows ?? {}).flatMap(rows => rows.flatMap(row => row.nodes)),
  ...(resolved.page ? [resolved.page] : []),
]

/** Every copy of every element, in the order they are on the page. */
export function shownElements(tree: ResolvedNode | null, elements: Elements): Shown[] {
  const found: Shown[] = []
  const visit = (resolved: ResolvedNode, form: Shown | null, isHidden: boolean) => {
    const element = elements.get(resolved.id)
    if (!element) return
    const shown: Shown = { resolved, element, form, isHidden: isHidden || !!resolved.isHidden }
    if (isForm(element)) shown.form = shown
    found.push(shown)
    inside(resolved).forEach(child => visit(child, shown.form, shown.isHidden))
  }
  if (tree) visit(tree, null, false)
  return found
}

/** The properties of a copy: its own, with the ones worked out from code. */
export const propsOf = ({ element, resolved }: Shown) => ({ ...element.props, ...resolved.props })

/** Elements a condition keeps off the page, told by their parent being there without them. */
function hiddenElements(shown: Shown[]): PreviewSnapshot['hidden'] {
  const present = new Set(shown.map(item => item.resolved.id))
  const conditionOf = (node: UiNode) =>
    node.branch === BranchKind.Else ? 'else' : node.vIf?.trim() || (node.vFor ? `repeat ${node.vFor}` : '')
  const missing = shown.flatMap(({ element }) =>
    childNodes(element).filter(child => !present.has(child.id) && conditionOf(child)),
  )
  const switchedOff = shown.filter(item => item.resolved.isHidden).map(item => item.element)
  const entries = [
    ...missing.map(node => ({ id: node.id, name: node.name, condition: conditionOf(node) })),
    ...switchedOff.map(node => ({ id: node.id, name: node.name, condition: node.vShow ?? '' })),
  ]
  return [...new Map(entries.map(entry => [entry.id, entry])).values()]
}

export function errorsOfInputs(shown: Shown[]) {
  return shown
    .filter(item => item.element.model)
    .map(item => {
      const { element, resolved } = item
      const error = checkRules(element.rules, resolved.model)
      return {
        id: element.id,
        name: element.name,
        variable: element.model!,
        value: resolved.model,
        ...(error ? { error } : {}),
      }
    })
}

/** The same picture of the page that Preview of other projects gives an agent. */
export function snapshotOf(
  tree: ResolvedNode | null,
  elements: Elements,
  page: Page,
  variables: Record<string, unknown>,
  message?: string,
): PreviewSnapshot {
  const all = shownElements(tree, elements)
  const visible = all.filter(item => !item.isHidden)
  return {
    page: { id: page.id, name: page.name, path: page.path },
    variables,
    texts: visible
      .filter(item => item.element.type === TEXT_NODE_TYPE)
      .flatMap(item => item.resolved.text?.trim() || []),
    hidden: hiddenElements(all),
    inputs: errorsOfInputs(visible),
    tables: visible.flatMap(item => {
      const summary = behaviorOf(item.element.type).summarize?.({ ...item.element, props: propsOf(item) }, {})
      return summary ? [{ id: item.element.id, name: item.element.name, ...summary }] : []
    }),
    ...(message ? { message } : {}),
  }
}
