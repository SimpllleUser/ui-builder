import { IssueSeverity, auditProject, isScriptProject } from '../../../entities/ui-node'
import type { McpCommand } from './mcpCommandUtils'

export const MCP_DIAGNOSTIC_COMMANDS: Record<string, McpCommand> = {
  /** Problems that would break the page in Preview, found without running it. */
  check_project: store => {
    const issues = auditProject(store.project, store.prefabs)
    const count = (severity: IssueSeverity) => issues.filter(issue => issue.severity === severity).length
    return {
      ok: count(IssueSeverity.Error) === 0,
      errors: count(IssueSeverity.Error),
      warnings: count(IssueSeverity.Warning),
      info: count(IssueSeverity.Info),
      issues,
    }
  },

  // ─── Trying the page in Preview ────────────────────────────────────────────
  // A project with code runs away from the editor, so its answers arrive when the code has dealt with the move.
  preview_start: store => {
    if (isScriptProject(store.project)) return store.scriptAgent.start()
    store.startPreview()
    return store.describePreview()
  },
  preview_stop: store => {
    store.isPreviewMode = false
    return { previewing: false }
  },
  preview_state: store => {
    if (!store.isPreviewMode) throw new Error('Preview is not running. Call preview_start first.')
    return isScriptProject(store.project) ? store.scriptAgent.describe() : store.describePreview()
  },
  preview_click: (store, a) => {
    if (isScriptProject(store.project)) return store.scriptAgent.click(String(a.id), a.row, a.copy)
    store.previewClick(String(a.id), a.row, a.copy)
    return store.describePreview()
  },
  preview_submit: (store, a) => {
    if (isScriptProject(store.project)) return store.scriptAgent.submit(String(a.id), a.copy)
    const errors = store.previewSubmit(String(a.id), a.copy)
    return { submitted: !errors.length, errors, ...store.describePreview() }
  },
  preview_input: (store, a) => {
    if (isScriptProject(store.project)) return store.scriptAgent.input(String(a.id), a.value, a.copy)
    store.previewInput(String(a.id), a.value, a.copy)
    return store.describePreview()
  },
  preview_navigate: (store, a) => {
    if (!store.isPreviewMode) throw new Error('Preview is not running. Call preview_start first.')
    if (isScriptProject(store.project)) return store.scriptAgent.navigate(String(a.path))
    store.navigate(String(a.path))
    return store.describePreview()
  },
  preview_reset: store => {
    if (!store.isPreviewMode) throw new Error('Preview is not running. Call preview_start first.')
    if (isScriptProject(store.project)) return store.scriptAgent.reset()
    store.resetPreview()
    return store.describePreview()
  },
}
