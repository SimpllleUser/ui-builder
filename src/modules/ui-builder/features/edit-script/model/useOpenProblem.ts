/** Opens the script a problem of Preview is in, on its line. */
import { GLOBAL_SCRIPT, ScriptLevel, useUiTreeStore } from '../../../entities/ui-node'
import { useScriptPanel } from './useScriptPanel'

export function useOpenProblem() {
  const store = useUiTreeStore()
  const { open } = useScriptPanel()
  return (script: string, line: number) => {
    if (script === GLOBAL_SCRIPT) return open(ScriptLevel.Global, line)
    if (store.project.pages.some(page => page.id === script)) {
      store.selectPage(script)
      return open(ScriptLevel.Page, line)
    }
    store.selectNode(script)
    open(ScriptLevel.Element, line)
  }
}
