/**
 * A project with code as one JavaScript function body. The scripts nest as their names do (global, then page, then
 * element), so they are real closures. Template expressions run inside `with` layers of those names, which unwraps
 * refs and lets `count = 1` write them, as a Vue template does.
 */
import { declarationsOf, syntaxProblemOfScript } from '../../../../../../../../shared/lib/js-analysis'
import { helperSources, type HelperName } from '../../../expressionToJs'
import type { Page, UiNode } from '../../../types'
import { GLOBAL_SCRIPT, type RuntimeProblem } from '../protocol'
import { json, scriptSection, scopeOf, type ProgramContext } from './context'
import { list } from './elements'

export interface ProgramSources {
  globalScript: string
  pages: Page[]
  layout: UiNode | null
}

export interface Program {
  code: string
  /** What was left out because it cannot be read. */
  problems: RuntimeProblem[]
}
export function buildProgram({ globalScript, pages, layout }: ProgramSources): Program {
  const problems: RuntimeProblem[] = []
  const helpers = new Set<HelperName>()
  const serial = { next: 0 }
  const readable = (script: string, where: string, scriptKey: string, scopeId: string) => {
    const problem = syntaxProblemOfScript(script)
    if (problem) problems.push({ nodeId: '', message: `${where}: ${problem}` })
    // One failing statement must not take the whole page with it.
    return problem ? '' : scriptSection(script, '', scriptKey, scopeId)
  }
  const namesOf = (script: string) => declarationsOf(script).map(binding => binding.name)
  const root = (layers: string[], key: string): ProgramContext => ({
    layers,
    holders: [],
    key,
    formKey: null,
    helpers,
    problems,
    serial,
  })

  const global = readable(globalScript, 'Global code', GLOBAL_SCRIPT, json('global'))
  const globalNames = global ? namesOf(globalScript) : []
  const pageCode = pages.map(page => {
    const body = readable(page.script ?? '', `Code of the page “${page.name}”`, page.id, json(`page:${page.id}`))
    const names = body ? namesOf(page.script!) : []
    return `__page(${json(page.id)}, ${json(page.path)}, () => {
${body}
;const __p = ${scopeOf(names)}
__expose(__p)
return () => ${list(root(['__g', '__p'], json(page.id)), [page.root])}[0]
})`
  })
  const layoutCode = layout ? `__layout(() => ${list(root(['__g'], "'layout'"), [layout])}[0])` : ''
  const globalCode = [global, `;const __g = ${scopeOf(globalNames)}`, '__expose(__g)']
  const code = [...globalCode, ...pageCode, layoutCode].join('\n')
  const helperCode = helperSources(helpers).join('\n')
  return { code: `${helperCode}\n${code}`, problems }
}
