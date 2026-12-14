import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useEventListener, useMutationObserver, useResizeObserver } from '@vueuse/core'

/**
 * Calls `update` on the next frame whenever something drawn on the canvas may have moved: its content, its size
 * or its scroll position. `update` must not change anything when nothing moved, or it would call itself forever.
 * Returns a function that asks for an update.
 */
export function useCanvasUpdates(container: () => HTMLElement | undefined, update: () => void) {
  let frame = 0
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }
  useResizeObserver(container, schedule)
  useMutationObserver(container, schedule, { childList: true, subtree: true, attributes: true, characterData: true })
  useEventListener(container, 'scroll', schedule, { passive: true })
  useEventListener('resize', schedule)
  onMounted(schedule)
  watch(container, schedule)
  onBeforeUnmount(() => cancelAnimationFrame(frame))
  return schedule
}
