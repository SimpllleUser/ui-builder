/** Problems of the code written in a project: what cannot be read, names nothing declares, broken branch chains. */
import {
  AppHelper,
  declarationsOf,
  freeNamesOf,
  syntaxProblemOfExpression,
  syntaxProblemOfScript,
  VUE_API,
} from '../../../../../../shared/lib/js-analysis'
import { TEXT_NODE_TYPE } from '../constants'
import { ActionType, BranchKind, EventName, IssueKind, IssueSeverity } from '../enums'
import { eventEntries } from '../events'
import { globalBindings, walkScoped, type ScopedNode } from './scope'
import type { Project, UiNode } from '../types'
import type { Issue } from '../projectAudit'

/** Names every template and script has without declaring them. */
const ALWAYS_AVAILABLE: ReadonlySet<string> = new Set(
  (
    'Math JSON Number String Boolean Array Object Date Promise Map Set console window document localStorage ' +
    'setTimeout clearTimeout setInterval clearInterval parseInt parseFloat isNaN isFinite undefined NaN Infinity ' +
    'Error Intl RegExp Symbol fetch URL encodeURIComponent decodeURIComponent structuredClone crypto alert props'
  ).split(' '),
)
/** What the event itself hands to its code. */
const EVENT_NAMES: Record<EventName, string[]> = {
  [EventName.Click]: ['item', '$event'],
  [EventName.Change]: ['value', '$event'],
  [EventName.Submit]: ['$event'],
  [EventName.Mounted]: ['$event'],
}
const BINDING = /\{\{\s*([^{}]+?)\s*\}\}/g

const shortText = (node: UiNode) =>
  node.type === TEXT_NODE_TYPE ? `The text “${node.name.slice(0, 30)}”` : `“${node.name}”`

type Report = (kind: IssueKind, message: string, severity?: IssueSeverity) => void

function checkNames(code: string, visible: ReadonlySet<string>, where: string, report: Report) {
  const unknown = freeNamesOf(code).filter(name => !visible.has(name) && !ALWAYS_AVAILABLE.has(name))
  for (const name of unknown) report(IssueKind.UnknownVariable, `${where} uses “${name}”, which no script declares.`)
}

function checkExpression(text: string, visible: ReadonlySet<string>, where: string, report: Report) {
  const problem = syntaxProblemOfExpression(text)
  if (problem) report(IssueKind.InvalidCondition, `${where}: ${problem}`)
  else checkNames(`(${text}\n)`, visible, where, report)
}

function checkScript(code: string, visible: ReadonlySet<string>, where: string, report: Report) {
  const problem = syntaxProblemOfScript(code)
  if (problem) return report(IssueKind.InvalidScript, `${where}: ${problem}`)
  const own = declarationsOf(code).map(binding => binding.name)
  // A script has Vue's functions without importing them; the export adds the imports.
  checkNames(code, new Set([...visible, ...own, ...VUE_API, ...Object.values(AppHelper)]), where, report)
}

/** Whether an element can follow the one before it as its `else` or `else-if`. */
function branchProblem(node: UiNode, siblings: UiNode[]): string | null {
  if (!node.branch) return null
  const previous = siblings[siblings.indexOf(node) - 1]
  if (!previous?.vIf?.trim() && previous?.branch !== BranchKind.ElseIf)
    return 'is “else”, but the element before it has no condition.'
  if (previous.branch === BranchKind.Else) return 'follows an “else”, which already ends the chain.'
  if (previous.vFor && !previous.branch) return 'follows a repeated element, whose condition is checked per copy.'
  return node.branch === BranchKind.ElseIf && !node.vIf?.trim() ? 'is “else if” with no condition.' : null
}

function checkNode({ node, siblings, outer, inner }: ScopedNode, report: Report) {
  const here = shortText(node)
  const branch = branchProblem(node, siblings)
  if (branch) report(IssueKind.InvalidBranch, `${here} ${branch}`)
  // An `else` has no condition of its own; a repeated element's condition sees each copy.
  if (node.vIf?.trim() && node.branch !== BranchKind.Else)
    checkExpression(node.vIf, outer, `${here} (show only when)`, report)
  if (node.vShow?.trim()) checkExpression(node.vShow, outer, `${here} (visible when)`, report)
  if (node.vFor?.trim()) checkExpression(node.vFor, outer, `${here} (repeat)`, report)
  if (node.loop?.key?.trim()) checkExpression(node.loop.key, outer, `${here} (key of the repeat)`, report)
  if (node.script?.trim()) checkScript(node.script, outer, `The code of ${here}`, report)
  if (node.model?.trim()) checkExpression(node.model, inner, `${here} (link to a variable)`, report)

  const texts = [
    ...(node.type === TEXT_NODE_TYPE ? [node.name] : []),
    ...Object.values(node.props).filter((value): value is string => typeof value === 'string'),
  ]
  for (const text of texts)
    for (const [, expression] of text.matchAll(BINDING)) checkExpression(expression, inner, here, report)

  for (const [event, actions] of eventEntries(node.events)) {
    const visible = new Set([...inner, ...EVENT_NAMES[event], ...Object.values(AppHelper)])
    for (const action of actions) {
      if (action.type === ActionType.Run) {
        const problem = syntaxProblemOfScript(action.code, true)
        if (problem) report(IssueKind.InvalidScript, `${here} (${event}): ${problem}`)
        else checkNames(action.code, visible, `${here} (${event})`, report)
      } else if ('key' in action && action.key && !visible.has(action.key)) {
        report(IssueKind.UnknownVariable, `${here} (${event}) writes “${action.key}”, which no script declares.`)
      }
    }
  }
}

export function auditScripts(project: Project): Issue[] {
  const issues: Issue[] = []
  const reporter =
    (extra: Partial<Issue>): Report =>
    (kind, message, severity = IssueSeverity.Error) =>
      issues.push({ kind, severity, message, ...extra })

  if (project.script?.trim()) checkScript(project.script, new Set(), 'The global code', reporter({}))
  const global = new Set(globalBindings(project).map(binding => binding.name))
  for (const page of project.pages) {
    if (page.script?.trim())
      checkScript(page.script, global, `The code of the page “${page.name}”`, reporter({ pageId: page.id }))
  }
  for (const scoped of walkScoped(project)) {
    const { node, pageId } = scoped
    checkNode(scoped, reporter({ pageId, nodeId: node.id, nodeName: node.name }))
  }
  return issues
}
