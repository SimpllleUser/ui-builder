import { computed, shallowRef } from 'vue'
import { useEventListener } from '@vueuse/core'

/**
 * Follows the pointer across the whole window from a press until it is released, or until the component is gone.
 * `origin` is what the caller needs to remember from the moment the drag began.
 */
export function usePointerDrag<Origin extends object>(onMove: (event: PointerEvent, origin: Origin) => void) {
  const origin = shallowRef<Origin | null>(null)
  const isDragging = computed(() => origin.value !== null)
  const target = computed(() => (isDragging.value ? window : null))

  useEventListener<PointerEvent>(target, 'pointermove', event => {
    if (origin.value) onMove(event, origin.value)
  })
  useEventListener(target, ['pointerup', 'pointercancel'], () => (origin.value = null))

  return { isDragging, start: (from: Origin) => (origin.value = from) }
}
