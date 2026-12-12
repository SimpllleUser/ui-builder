/** A project of variables, formulas and lists of actions rewritten as one with code. */
import { LogicMode } from '../enums'
import { expressionError } from '../expression'
import { expressionToJs, helperSources, type HelperName } from '../expressionToJs'
import { TEXT_NODE_TYPE } from '../constants'
import { AMBIENT_NAMES } from '../variableUsage'
import { declarations } from '../declarations'
import { pathToJs } from '../vueBindings'
import { isScriptProject } from './logicMode'
import type { Project, UiNode } from '../types'

const BINDING = /\{\{\s*([^{}]+?)\s*\}\}/g
const rewriteText = (text: string) => text.replace(BINDING, (_, path: string) => `{{ ${pathToJs(path)} }}`)

/**
 * The same project with its logic as code. Elements keep their lists of actions, which work on the names the
 * script declares; conditions and `{{ }}` values become JavaScript.
 */
export function convertToScriptProject(project: Project): Project {
  if (isScriptProject(project)) return project
  // A loading variable may exist only as the one a data source switches off.
  const loading = Object.values(project.sources ?? {}).flatMap(source => source.loadingVariable ?? [])
  const names = [...new Set([...Object.keys(project.state), ...Object.keys(project.computed ?? {}), ...loading])]
  const known = new Set([...names, ...AMBIENT_NAMES])
  const helpers = new Set<HelperName>()

  const convert = (node: UiNode): UiNode => ({
    ...node,
    name: node.type === TEXT_NODE_TYPE ? rewriteText(node.name) : node.name,
    props: Object.fromEntries(
      Object.entries(node.props).map(([key, value]) => [key, typeof value === 'string' ? rewriteText(value) : value]),
    ),
    // A condition that cannot be read showed the element, so it is dropped rather than carried over as broken code.
    ...(node.vIf?.trim()
      ? { vIf: expressionError(node.vIf) ? undefined : expressionToJs(node.vIf, known, helpers) }
      : {}),
    children: node.children.map(convert),
    slots: Object.fromEntries(Object.entries(node.slots).map(([slot, nodes]) => [slot, nodes.map(convert)])),
  })

  const pages = project.pages.map(page => ({ ...page, root: convert(page.root) }))
  const layout = project.layout ? convert(project.layout) : null
  const { lines, requests } = declarations(names, project.state, project, helpers)
  const script = [...(helpers.size ? helperSources(helpers) : []), ...lines, ...requests].join('\n')
  // The sample data of the sources stays: Preview answers their requests with it, and the export writes mock files.
  const samples = Object.fromEntries(
    Object.keys(project.sources ?? {}).flatMap(name => (name in project.state ? [[name, project.state[name]]] : [])),
  )
  const converted: Project = { ...project, logic: LogicMode.Script, state: samples, pages, layout }
  delete converted.computed
  if (script) converted.script = script
  return converted
}
