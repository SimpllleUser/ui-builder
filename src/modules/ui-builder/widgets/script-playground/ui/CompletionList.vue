<script setup lang="ts">
import { ref, watch } from 'vue'
import { CompletionKind, type CompletionItem, type Description } from '../../../../../shared/lib/js-language'

const ICONS: Record<CompletionKind, string> = {
  [CompletionKind.Method]: 'mdi-cube-outline',
  [CompletionKind.Property]: 'mdi-key-variant',
  [CompletionKind.Variable]: 'mdi-variable',
  [CompletionKind.Function]: 'mdi-function-variant',
  [CompletionKind.Keyword]: 'mdi-code-tags',
  [CompletionKind.Type]: 'mdi-shape-outline',
}

const props = defineProps<{
  items: CompletionItem[]
  selected: number
  description: Description | null
  /** Where the word being completed starts, in lines and characters. */
  row: number
  column: number
  scrollLeft: number
}>()
defineEmits<{ pick: [item: CompletionItem] }>()

const root = ref<HTMLElement>()
const list = ref<HTMLElement>()
watch(
  () => props.selected,
  () => list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }),
  { flush: 'post' },
)
// Near the bottom of the window the list would open out of sight.
watch(
  () => props.items,
  () => root.value?.scrollIntoView({ block: 'nearest' }),
  { flush: 'post', immediate: true },
)
</script>

<template>
  <div
    ref="root"
    class="completion"
    :style="{
      top: `calc(var(--code-padding) + ${row + 1} * var(--code-line))`,
      left: `max(0px, min(calc(12px + ${column}ch - ${scrollLeft}px), 100% - var(--popup-width)))`,
    }"
  >
    <ul ref="list" class="completion__options" role="listbox" aria-label="Підказки">
      <li
        v-for="(item, index) in items"
        :key="item.label"
        class="completion__option"
        role="option"
        :aria-selected="index === selected"
        @mousedown.prevent
        @click="$emit('pick', item)"
      >
        <VIcon :icon="ICONS[item.kind]" size="14" />
        <span>{{ item.label }}</span>
      </li>
    </ul>
    <div v-if="description" class="completion__description">
      <div>{{ description.signature }}</div>
      <p v-if="description.documentation">{{ description.documentation }}</p>
    </div>
  </div>
</template>

<style scoped>
.completion {
  --popup-width: 380px;
  position: absolute;
  z-index: 2;
  width: var(--popup-width);
  max-width: 100%;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.25);
  border-radius: 6px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
}
.completion__options {
  max-height: 180px;
  overflow-y: auto;
  list-style: none;
}
.completion__description {
  max-height: 100px;
  overflow-y: auto;
  padding: 4px 8px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.15);
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.completion__description p {
  opacity: 0.7;
}
.completion__option {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  cursor: pointer;
}
.completion__option[aria-selected='true'] {
  background: rgba(var(--v-theme-primary), 0.28);
}
</style>
