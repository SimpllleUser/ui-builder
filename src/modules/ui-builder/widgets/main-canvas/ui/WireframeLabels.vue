<script setup lang="ts">
import { shallowRef } from 'vue'
import {
  columnsForWidth,
  getComponentDef,
  GRID_COLUMN_TYPE,
  GRID_COLUMNS,
  ROOT_NODE_ID,
  useUiTreeStore,
  walkNodes,
} from '../../../entities/ui-node'
import { elementBox } from '../model/canvasGeometry'
import { useCanvasUpdates } from '../model/useCanvasUpdates'
import { placeLabels, wireframeLabel, type LabelledElement, type PlacedLabel } from '../model/wireframeLabels'

/**
 * The names of the containers, drawn over the canvas; the other elements are named on hover, so labels do not cover
 * what the page says. They are not put into the components themselves, so the page is laid out exactly as without
 * them. A label selects its element, which is the way to a container that its children fill completely.
 */
const props = defineProps<{ container?: HTMLElement }>()
const store = useUiTreeStore()
const labels = shallowRef<PlacedLabel[]>([])

/** How much of its row a column takes, measured, so it is right for every screen size and for automatic widths. */
function columnShare(element: HTMLElement, width: number) {
  const rowWidth = element.parentElement?.getBoundingClientRect().width ?? 0
  return `${columnsForWidth(width, rowWidth)}/${GRID_COLUMNS}`
}

function labelled(container: HTMLElement): LabelledElement[] {
  const nodes = new Map([...walkNodes(store.rootNode)].map(node => [node.id, node]))
  return [...container.querySelectorAll<HTMLElement>('.canvas-device [data-node-id]')].flatMap(element => {
    const node = nodes.get(element.dataset.nodeId!)
    const definition = node && getComponentDef(node.type)
    if (!node || !definition?.isWrapContainer || node.id === ROOT_NODE_ID) return []
    const box = elementBox(container, element)
    if (!box.width || !box.height) return []
    const note = node.type === GRID_COLUMN_TYPE ? columnShare(element, box.width) : undefined
    return [{ id: node.id, text: wireframeLabel(definition.label, node.name, node.props, note), box }]
  })
}

const update = () => {
  const next = props.container ? placeLabels(labelled(props.container)) : []
  // Drawing the labels is itself a change of the canvas, so nothing may be drawn again when nothing moved.
  if (JSON.stringify(next) !== JSON.stringify(labels.value)) labels.value = next
}
useCanvasUpdates(() => props.container, update)

const select = (event: MouseEvent, id: string) =>
  event.shiftKey || event.metaKey || event.ctrlKey ? store.toggleMultiSelect(id) : store.selectNode(id)
</script>

<template>
  <!-- Out of the tab order: the keyboard selects elements in the Layers tree. -->
  <button
    v-for="label in labels"
    :key="label.id"
    type="button"
    tabindex="-1"
    class="wireframe-label"
    :style="{ top: `${label.top}px`, left: `${label.left}px` }"
    @click.stop="select($event, label.id)"
  >
    {{ label.text }}
  </button>
</template>

<style scoped>
.wireframe-label {
  position: absolute;
  z-index: 3;
  padding: 0 4px;
  border-radius: 3px;
  background: rgb(214, 234, 255);
  color: rgb(16, 52, 92);
  font:
    600 10px/14px 'JetBrains Mono Variable',
    monospace;
  white-space: nowrap;
  cursor: pointer;
}
.wireframe-label:hover {
  background: rgb(255, 183, 77);
}
</style>
