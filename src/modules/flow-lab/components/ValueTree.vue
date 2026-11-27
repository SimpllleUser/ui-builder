<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatValue } from '../model/values'
import FlashValue from './FlashValue.vue'

const props = defineProps<{ value: unknown }>()

const isBranch = (value: unknown): value is object => value !== null && typeof value === 'object'
const entries = computed(() =>
  isBranch(props.value) ? Object.entries(props.value) : [['value', props.value] as const],
)
const open = ref(new Set<string>())
const toggle = (key: string) => {
  if (!open.value.delete(key)) open.value.add(key)
}
</script>

<template>
  <ul class="value-tree">
    <li v-for="[key, item] in entries" :key="key">
      <component
        :is="isBranch(item) ? 'button' : 'div'"
        :type="isBranch(item) ? 'button' : undefined"
        class="value-tree__row"
        :aria-expanded="isBranch(item) ? open.has(key) : undefined"
        @click="isBranch(item) && toggle(key)"
      >
        <VIcon v-if="isBranch(item)" size="14" :icon="open.has(key) ? 'mdi-chevron-down' : 'mdi-chevron-right'" />
        <span v-else class="value-tree__spacer" />
        <span class="value-tree__key">{{ key }}</span>
        <FlashValue :signal="formatValue(item)">{{ formatValue(item) }}</FlashValue>
      </component>
      <ValueTree v-if="isBranch(item) && open.has(key)" :value="item" />
    </li>
  </ul>
</template>

<style scoped>
.value-tree {
  list-style: none;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
}
.value-tree .value-tree {
  padding-left: 16px;
}
.value-tree__row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 1px 0;
  text-align: left;
}
.value-tree__spacer {
  width: 14px;
}
.value-tree__key {
  opacity: 0.65;
}
.value-tree__key::after {
  content: ':';
}
</style>
