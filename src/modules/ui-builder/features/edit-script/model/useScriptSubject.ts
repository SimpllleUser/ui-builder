/** What the code panel is about now: the page being edited and the selected element, if it has code of its own. */
import { computed } from 'vue'
import { useUiTreeStore } from '../../../entities/ui-node'

export function useScriptSubject() {
  const store = useUiTreeStore()
  const page = computed(
    () => store.project.pages.find(item => item.id === store.activePageId) ?? store.project.pages[0],
  )
  /** The selected element, unless it is the page itself, whose code is the page's. */
  const element = computed(() => {
    const id = store.selectedNodeId
    return id && id !== page.value.root.id ? store.findNodeById(id) : null
  })
  return { page, element }
}
