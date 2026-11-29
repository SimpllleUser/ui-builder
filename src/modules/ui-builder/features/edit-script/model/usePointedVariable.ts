/** Pointing at a name in the code outlines the elements of the running Preview that show it. */
import { onScopeDispose, type Ref } from 'vue'
import { declarationsOf } from '../../../../../shared/lib/js-analysis'
import { isScriptProject, ScriptLevel, useUiTreeStore, type ScriptTarget } from '../../../entities/ui-node'

export function usePointedVariable(target: Ref<ScriptTarget>, text: Ref<string>) {
  const store = useUiTreeStore()

  /** An element's own variable lives in its copies; any other name is a shared or page one. */
  const variableOf = (name: string) => {
    const { level, nodeId } = target.value
    const isOwn = level === ScriptLevel.Element && declarationsOf(text.value).some(item => item.name === name)
    return isOwn && nodeId ? { name, owner: nodeId } : { name }
  }

  const pointAt = (name: string | null) => {
    if (!store.isPreviewMode || !isScriptProject(store.project)) return
    store.markScript(name ? { variable: variableOf(name) } : null)
  }
  onScopeDispose(() => pointAt(null))
  return pointAt
}
