/** What surrounds a script when it runs, written as code, so the editor knows the names and types it can use. */
import { splitImports, syntaxProblemOfScript } from '../../../../../../shared/lib/js-analysis'
import type { CodeScope } from '../../../../../../shared/lib/js-language'
import { findPath } from '../treeUtils'
import type { Project, UiNode } from '../types'
import { loopNames } from './scope'

/** Whose script is meant. */
export enum ScriptLevel {
  Global = 'global',
  Page = 'page',
  Element = 'element',
}

export interface ScriptTarget {
  level: ScriptLevel
  pageId: string
  /** The element, for `Element`. */
  nodeId?: string
}

/** A script that cannot be read would spoil the types of everything inside it, so it is left out. */
const readable = (script?: string) =>
  script?.trim() && !syntaxProblemOfScript(script) ? splitImports(script).body : ''

/** The names a repeat or a table cell around the code gives it. */
function handedNames(node: UiNode, slotChild?: UiNode): string {
  const lines: string[] = []
  if (node.vFor?.trim()) {
    const { item, index } = loopNames(node)
    lines.push(`const ${item} = __each(${node.vFor.trim()}); const ${index} = 0`)
  }
  const isCell = !!slotChild && !node.children.includes(slotChild)
  if (isCell) lines.push('let item, value, index')
  return lines.join('\n')
}

/** The elements from the top of the page, or of the shared layout, down to the one meant. */
function pathTo(project: Project, pageId: string, nodeId: string): UiNode[] {
  const page = project.pages.find(item => item.id === pageId)
  const onPage = page && findPath(nodeId, page.root)
  if (onPage) return onPage
  return (project.layout && findPath(nodeId, project.layout)) || []
}

export function editorScope(project: Project, { level, pageId, nodeId }: ScriptTarget): CodeScope {
  if (level === ScriptLevel.Global) return { before: '', after: '' }
  const outer = [readable(project.script)]
  if (level === ScriptLevel.Element) {
    const path = pathTo(project, pageId, nodeId ?? '')
    const isLayout = !!project.layout && path[0]?.id === project.layout.id && !!findPath(nodeId ?? '', project.layout)
    if (!isLayout) outer.push(readable(project.pages.find(page => page.id === pageId)?.script))
    path.forEach((node, position) => {
      const handed = handedNames(node, path[position + 1])
      // The element's own script sees the names of its own repeat, and nothing else of itself.
      const script = position === path.length - 1 ? '' : readable(node.script)
      if (handed || script) outer.push([handed, script].filter(Boolean).join('\n;{\n'))
    })
  }
  // Each level is a block inside the one before, so an inner name may repeat an outer one.
  const before = outer.map(code => `${code}\n;{\n`).join('')
  const depth = before.split(';{').length - 1
  return { before, after: `\n${'}'.repeat(depth)}` }
}
