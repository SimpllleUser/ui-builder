/** Whether the code panel is open and on which level. One panel, opened from several places. */
import { reactive, readonly } from 'vue'
import { ScriptLevel } from '../../../entities/ui-node'

/** `jump` counts the requests to go to a line, so asking for the same line again still moves there. */
const panel = reactive({ isOpen: false, level: ScriptLevel.Global, line: 0, jump: 0 })

export function useScriptPanel() {
  return {
    panel: readonly(panel),
    open(level: ScriptLevel, line = 0) {
      panel.level = level
      panel.isOpen = true
      panel.line = line
      if (line) panel.jump++
    },
    close: () => (panel.isOpen = false),
    /** Opens the panel on `level`, or closes it when it is open already (closing leaves the level as it was). */
    toggle(level: ScriptLevel) {
      if (panel.isOpen) panel.isOpen = false
      else {
        panel.level = level
        panel.isOpen = true
      }
    },
  }
}
