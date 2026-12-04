/** What surrounds a script when it runs, written as code, so the editor knows the names and types it can use. */
import { declarationsOf, splitImports, syntaxProblemOfScript } from '../../../../../../shared/lib/js-analysis'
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

/** The blocks of everything around an element, outermost first; `withOwn` includes the element's own script. */
function blocksAround(project: Project, pageId: string, nodeId: string, withOwn: boolean): string[] {
  const path = pathTo(project, pageId, nodeId)
  const isLayout = !!project.layout && !!findPath(nodeId, project.layout) && path[0]?.id === project.layout.id
  const page = isLayout ? '' : readable(project.pages.find(item => item.id === pageId)?.script)
  const elements = path.flatMap((node, position) => {
    const handed = handedNames(node, path[position + 1])
    const isOwn = position === path.length - 1
    const script = isOwn && !withOwn ? '' : readable(node.script)
    return handed || script ? [[handed, script].filter(Boolean).join('\n;{\n')] : []
  })
  return [page, ...elements]
}

/** Each level is a block inside the one before, so an inner name may repeat an outer one. */
function nested(levels: string[]): CodeScope {
  const before = levels.map(code => `${code}\n;{\n`).join('')
  const depth = before.split(';{').length - 1
  return { before, after: `\n${'}'.repeat(depth)}` }
}

export function editorScope(project: Project, { level, pageId, nodeId }: ScriptTarget): CodeScope {
  if (level === ScriptLevel.Global) return { before: '', after: '' }
  const inside = level === ScriptLevel.Element ? blocksAround(project, pageId, nodeId ?? '', false) : []
  return nested([readable(project.script), ...inside])
}

/**
 * Blocks that give the declared names again as a template sees them, with refs unwrapped. Two of them, as a name
 * cannot be declared from itself in one block.
 */
function unwrapped(blocks: string[]): string[] {
  // Handed names are plain values already; their lines are not whole scripts and are not read.
  const names = [...new Set(blocks.flatMap(block => block.split('\n;{\n').flatMap(declarationsOf)).map(b => b.name))]
  if (!names.length) return []
  const list = names.join(', ')
  return [`const __names = __template({ ${list} })`, `let { ${list} } = __names`]
}

export interface ExpressionPlace {
  /** The element's own names are seen by what is on it, not by the condition or list that creates it. */
  withOwnScript: boolean
  /** Names an event hands to its code, such as `value`. */
  handed?: string[]
}

/** What surrounds a piece of code written in a field of an element. */
export function expressionScope(
  project: Project,
  pageId: string,
  nodeId: string,
  { withOwnScript, handed = [] }: ExpressionPlace,
): CodeScope {
  const scripts = [readable(project.script), ...blocksAround(project, pageId, nodeId, withOwnScript)]
  const event = handed.length ? [`let ${handed.map(name => `${name}: any`).join(', ')}`] : []
  return nested([...scripts, ...unwrapped(scripts), ...event])
}
