/** Marks on the previewed page: a flash on what has just changed, and an outline on what is pointed at. */
import { onScopeDispose, watch } from 'vue'
import { PREVIEW_KEY_ATTRIBUTE, useUiTreeStore } from '../../../entities/ui-node'

const FLASH_COLOR = '#ff8f00'
const MARK_COLOR = '#2979ff'
const FLASH_MS = 1200

const outline = (color: string, line = 'solid') => ({ outline: `2px ${line} ${color}`, outlineOffset: '2px' })

/** A dialog or a menu is marked around its content: the element itself covers the whole screen. */
const visiblePart = (element: Element) =>
  element.classList.contains('v-overlay') ? (element.querySelector('.v-overlay__content') ?? element) : element

/** `root` is where the page is drawn: the body of the Preview frame, or the canvas. */
export function usePreviewHighlights(root: () => HTMLElement | null | undefined) {
  const store = useUiTreeStore()
  /** The marks stay until they are cancelled. */
  let marks: Animation[] = []
  const clearMarks = () => {
    marks.forEach(mark => mark.cancel())
    marks = []
  }
  /** Dialogs and menus are drawn outside the page, in the frame's document or in the editor's. */
  const drawn = (keys: string[]) => {
    const page = root()
    if (!page) return []
    const wanted = new Set(keys)
    const documents = [...new Set([page.ownerDocument, document])]
    return documents
      .flatMap(item => [...item.querySelectorAll(`[${PREVIEW_KEY_ATTRIBUTE}]`)])
      .filter(element => wanted.has(element.getAttribute(PREVIEW_KEY_ATTRIBUTE)!))
      .map(visiblePart)
  }

  watch(
    () => store.scriptFlash,
    ({ keys }) => {
      const frames = [outline(FLASH_COLOR), { ...outline(FLASH_COLOR), offset: 0.6 }, outline('transparent')]
      for (const element of drawn(keys)) element.animate(frames, FLASH_MS)
    },
    { flush: 'post' },
  )
  watch(
    () => store.scriptMarkedKeys,
    keys => {
      clearMarks()
      const style = outline(MARK_COLOR, 'dashed')
      marks = drawn(keys).map(element => element.animate([style, style], { duration: 1, fill: 'forwards' }))
    },
    { flush: 'post' },
  )
  onScopeDispose(clearMarks)
}
