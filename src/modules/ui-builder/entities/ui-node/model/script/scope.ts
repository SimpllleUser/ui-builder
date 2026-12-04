/**
 * Who sees which names in a project with code: the global script is seen everywhere, a page's script on that page,
 * an element's script by what is inside it, and a repeat's names by the repeated element itself.
 */
import { declarationsOf, type Binding } from '../../../../../../shared/lib/js-analysis'
import { behaviorOf } from '../componentBehaviors'

import type { Project, UiNode } from '../types'

export const DEFAULT_ITEM_NAME = 'item'
export const DEFAULT_INDEX_NAME = 'index'
/** What a table cell and a row click hand to the template. */
const CELL_NAMES = ['item', 'value', 'index']

export const loopNames = (node: UiNode) => ({
  item: node.loop?.item || DEFAULT_ITEM_NAME,
  index: node.loop?.index || DEFAULT_INDEX_NAME,
})

export const globalBindings = (project: Pick<Project, 'script'>): Binding[] => declarationsOf(project.script ?? '')

export interface ScopedNode {
  node: UiNode
  /** Missing for the shared layout. */
  pageId?: string
  /** The elements it stands among, for conditions that depend on the one before. */
  siblings: UiNode[]
  /** Names its own condition and repeat see: its script is not among them, as those are written outside it. */
  outer: ReadonlySet<string>
  /** Names its text, properties, events and children see. */
  inner: ReadonlySet<string>
}

function* walk(siblings: UiNode[], names: ReadonlySet<string>, pageId: string | undefined): Generator<ScopedNode> {
  for (const node of siblings) {
    const repeat = node.vFor ? Object.values(loopNames(node)) : []
    const outer = new Set([...names, ...repeat])
    const inner = new Set([...outer, ...declarationsOf(node.script ?? '').map(binding => binding.name)])
    yield { node, pageId, siblings, outer, inner }
    yield* walk(node.children, inner, pageId)
    // Content of a slot, such as a table cell, also gets what the slot hands over.
    const handed = behaviorOf(node.type)
    for (const [slot, nodes] of Object.entries(node.slots))
      yield* walk(nodes, new Set([...inner, ...(handed.slotParams?.(slot)?.length ? CELL_NAMES : [])]), pageId)
  }
}

export function* walkScoped(project: Project): Generator<ScopedNode> {
  const global = globalBindings(project).map(binding => binding.name)
  for (const page of project.pages) {
    const names = new Set([...global, ...declarationsOf(page.script ?? '').map(binding => binding.name)])
    yield* walk([page.root], names, page.id)
  }
  if (project.layout) yield* walk([project.layout], new Set(global), undefined)
}

/** The names the script of this element gets from outside it. */
export function namesAround(project: Project, nodeId: string): string[] {
  for (const scoped of walkScoped(project)) if (scoped.node.id === nodeId) return [...scoped.outer]
  return []
}

/** The names the element with this id can use, or the global ones when there is no such element. */
export function namesAt(project: Project, nodeId: string | null | undefined): string[] {
  for (const scoped of walkScoped(project)) if (scoped.node.id === nodeId) return [...scoped.inner]
  return globalBindings(project).map(binding => binding.name)
}
