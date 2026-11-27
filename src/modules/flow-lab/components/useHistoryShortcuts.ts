import { useEventListener } from '@vueuse/core'
import { isInTextField } from '../../../shared/lib/dom'
import type { Flow } from '../model/useFlow'

/** Ctrl/⌘+Z, with Shift or as Ctrl+Y to redo. Text fields keep their own undo. */
export function useHistoryShortcuts(flow: Flow, isActive: () => boolean) {
  useEventListener(window, 'keydown', event => {
    if (!isActive() || !(event.ctrlKey || event.metaKey) || isInTextField(event.target)) return
    // The physical key, so the shortcut works with any keyboard layout.
    const isRedo = event.code === 'KeyY' || (event.code === 'KeyZ' && event.shiftKey)
    if (!isRedo && event.code !== 'KeyZ') return
    event.preventDefault()
    if (isRedo) flow.redo()
    else flow.undo()
  })
}
