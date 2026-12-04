<script setup lang="ts">
import type { ValueNode } from '../../../../../shared/lib/js-sandbox'

defineProps<{ text: string; nodes: ValueNode[]; label?: string }>()
</script>

<template>
  <details v-if="nodes.length" class="tree">
    <summary>
      <span v-if="label" class="tree__key">{{ label }}: </span>{{ text }}
    </summary>
    <ul class="tree__children">
      <li v-for="node in nodes" :key="node.key">
        <JsValueTree :label="node.key" :text="node.text" :nodes="node.children" />
      </li>
    </ul>
  </details>
  <div v-else class="tree__leaf">
    <span v-if="label" class="tree__key">{{ label }}: </span>{{ text }}
  </div>
</template>

<style scoped>
.tree summary {
  cursor: pointer;
}
.tree__children {
  padding-left: 16px;
  list-style: none;
}
/* Lines up with the text of the lines that have a marker. */
.tree__children .tree__leaf {
  padding-left: 1em;
}
.tree__key {
  opacity: 0.6;
}
</style>
