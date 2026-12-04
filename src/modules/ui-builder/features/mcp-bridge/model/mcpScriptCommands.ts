/** The code of a project with code: global, of a page, of an element, and the logic that only such projects have. */
import { auditProject, IssueSeverity } from '../../../entities/ui-node'
import { needEditable, ok, summarize, type McpCommand, type Store } from './mcpCommandUtils'
import { checkedScript, codeLogicPatch, needCode } from './mcpScriptLogic'

/** What is wrong after a change of code, such as a name nothing declares. */
const errorsOf = (store: Store) =>
  auditProject(store.project, store.prefabs).filter(issue => issue.severity === IssueSeverity.Error)

export const MCP_SCRIPT_COMMANDS: Record<string, McpCommand> = {
  set_script(store, a) {
    needCode(store)
    const code = checkedScript(a.code)
    if (a.id !== undefined && a.page !== undefined) throw new Error('Give id for an element or page for a page.')
    if (a.id !== undefined) {
      const node = needEditable(store, a.id)
      if (store.pages.some(page => page.root.id === node.id))
        throw new Error('The code of a page is set with page, not with the id of its root.')
      store.updateNodeLogic(node.id, { script: code })
      return { saved: `element ${node.id}`, errors: errorsOf(store) }
    }
    if (a.page !== undefined) {
      const page = store.pages.find(item => item.id === a.page || item.path === a.page)
      ok(!!page, `Page not found: ${String(a.page)}`)
      store.setScript(page!.id, code)
      return { saved: `page ${page!.path}`, errors: errorsOf(store) }
    }
    store.setScript(null, code)
    return { saved: 'global', errors: errorsOf(store) }
  },
  set_logic(store, a) {
    needCode(store)
    const node = needEditable(store, a.id)
    store.updateNodeLogic(node.id, codeLogicPatch(node, a))
    return summarize(node)
  },
}
