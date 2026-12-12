import { ScriptLevel } from '../../../entities/ui-node'
import { useScriptPanel } from './useScriptPanel'
import { useScriptSubject } from './useScriptSubject'

/** Opens or closes the code panel; it opens on the selected element's code, or on the global code when none is selected. */
export function useScriptPanelToggle() {
  const { toggle } = useScriptPanel()
  const { element } = useScriptSubject()
  return () => toggle(element.value ? ScriptLevel.Element : ScriptLevel.Global)
}
