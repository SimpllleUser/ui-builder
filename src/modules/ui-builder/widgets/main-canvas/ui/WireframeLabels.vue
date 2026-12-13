<script setup lang="ts">
import { shallowRef } from 'vue'
import { getComponentDef, ROOT_NODE_ID, TEXT_NODE_TYPE, useUiTreeStore, walkNodes } from '../../../entities/ui-node'
import { elementBox } from '../model/canvasGeometry'
import { useCanvasUpdates } from '../model/useCanvasUpdates'
import { placeLabels, wireframeLabel, type LabelledElement, type PlacedLabel } from '../model/wireframeLabels'

/**
 * The names of the components, drawn over the canvas. They are not put into the components themselves, so the page
 * is laid out exactly as without them.
 */
const props = defineProps<{ container?: HTMLElement }>()
const store = useUiTreeStore()
const labels = shallowRef<PlacedLabel[]>([])

function labelled(container: HTMLElement): LabelledElement[] {
  const nodes = new Map([...walkNodes(store.rootNode)].map(node => [node.id, node]))
  return [...container.querySelectorAll<HTMLElement>('.canvas-device [data-node-id]')].flatMap(element => {
    const node = nodes.get(element.dataset.nodeId!)
    if (!node || node.type === TEXT_NODE_TYPE || node.id === ROOT_NODE_ID) return []
    // Some fields pass the attribute to the `input` inside them.
    const box = elementBox(container, element.closest<HTMLElement>('.ui-builder-element') ?? element)
    if (!box.width || !box.height) return []
    const typeName = getComponentDef(node.type)?.label ?? node.type
    return [{ id: node.id, text: wireframeLabel(typeName, node.name, node.props), box }]
  })
}

const update = () => {
  const next = props.container ? placeLabels(labelled(props.container)) : []
  // Drawing the labels is itself a change of the canvas, so nothing may be drawn again when nothing moved.
  if (JSON.stringify(next) !== JSON.stringify(labels.value)) labels.value = next
}
useCanvasUpdates(() => props.container, update)
</script>

<template>
  <span
    v-for="label in labels"
    :key="label.id"
    class="wireframe-label"
    :style="{ top: `${label.top}px`, left: `${label.left}px` }"
    aria-hidden="true"
    >{{ label.text }}</span
  >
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
  pointer-events: none;
}
</style>
