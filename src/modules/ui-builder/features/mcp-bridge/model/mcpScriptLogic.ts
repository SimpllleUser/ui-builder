/** Checks of the code an agent sends: what cannot be read is refused with the reason, so nothing broken is saved. */
import {
  ActionType,
  BranchKind,
  isScriptProject,
  MAX_SCRIPT_LENGTH,
  type NodeLogicPatch,
  type UiNode,
  type UiNodeEvents,
} from '../../../entities/ui-node'
import { syntaxProblemOfExpression, syntaxProblemOfScript } from '../../../../../shared/lib/js-analysis'
import type { Args, Store } from './mcpCommandUtils'

const CODE_ONLY =
  'This project has no code: its logic is variables, formulas and actions. Create one with create_project { code: true }.'
const NAME = /^[A-Za-z_$][\w$]*$/

export function needCode(store: Store) {
  if (!isScriptProject(store.project)) throw new Error(CODE_ONLY)
}

export function checkedScript(code: unknown): string {
  if (typeof code !== 'string') throw new Error('code must be text. An empty text removes the script.')
  if (code.length > MAX_SCRIPT_LENGTH) throw new Error(`A script can have at most ${MAX_SCRIPT_LENGTH} characters.`)
  const problem = code.trim() ? syntaxProblemOfScript(code) : null
  if (problem) throw new Error(`The code cannot be read: ${problem}`)
  return code
}

function checkedExpression(field: string, text: string): string {
  const problem = text.trim() ? syntaxProblemOfExpression(text) : null
  if (problem) throw new Error(`${field} is not a JavaScript expression: ${problem}`)
  return text
}

/** In a project with code, what a binding names is JavaScript. */
export function checkBindings(store: Store, patch: Record<string, string | undefined>) {
  if (!isScriptProject(store.project)) return
  for (const [field, text] of Object.entries(patch)) if (text) checkedExpression(field, text)
}

/** “Run code” needs a project with code, and statements that can be read. */
export function checkRunActions(store: Store, events: UiNodeEvents | undefined) {
  for (const action of Object.values(events ?? {}).flat()) {
    if (action?.type !== ActionType.Run) continue
    needCode(store)
    const problem = syntaxProblemOfScript(action.code, true)
    if (problem) throw new Error(`The code of a run action cannot be read: ${problem}`)
  }
}

/**
 * What an agent says about the code logic of an element: `vShow`, `branch`, the names of a repeat (`item`, `index`,
 * `key`) and its own `script`. Only what is given changes; an empty text or null clears it.
 */
export function codeLogicPatch(node: UiNode, a: Args): NodeLogicPatch {
  const patch: NodeLogicPatch = {}
  if (a.vShow !== undefined) patch.vShow = checkedExpression('vShow', a.vShow ?? '')
  if (a.script !== undefined) patch.script = checkedScript(a.script ?? '')
  if (a.branch !== undefined) {
    const branches: unknown[] = Object.values(BranchKind)
    if (a.branch && !branches.includes(a.branch)) throw new Error(`branch is one of: ${branches.join(', ')}, or null.`)
    patch.branch = a.branch || null
  }
  if (['item', 'index', 'key'].every(name => a[name] === undefined)) return patch
  const loop = { ...node.loop }
  for (const name of ['item', 'index'] as const) {
    if (a[name] === undefined) continue
    if (a[name] && !NAME.test(a[name])) throw new Error(`${name} must be a name made of letters and digits.`)
    loop[name] = a[name] ?? ''
  }
  if (a.key !== undefined) loop.key = checkedExpression('key', a.key ?? '')
  patch.loop = loop
  return patch
}
