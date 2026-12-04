<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import type { CompletionItem, TypeClient } from '../../lib/js-language'
import { useTypeCheck } from './useTypeCheck'
import { useTypeCompletion } from './useTypeCompletion'
import CompletionList from './CompletionList.vue'

/** Suggestions and type errors for a one-line field. It exists while the field has the focus. */
const props = defineProps<{ client: TypeClient; text: string; position: number }>()
const emit = defineEmits<{ pick: [item: CompletionItem] }>()

const code = toRef(props, 'text')
const cursor = toRef(props, 'position')
const completion = useTypeCompletion(props.client, code, cursor)
const { items, selected, current, description, open, close, move } = completion
const problems = useTypeCheck(props.client, code)
const shownProblem = computed(() => problems.value[0]?.message)
const column = ref(0)

const pick = (item: CompletionItem) => {
  close()
  emit('pick', item)
}

const listKeys: Record<string, () => void> = {
  Enter: () => current.value && pick(current.value),
  Tab: () => current.value && pick(current.value),
  ArrowUp: () => move(-1),
  ArrowDown: () => move(1),
  Escape: close,
}

/** True when the key was meant for the suggestions, so the field must not act on it. */
function handleKey(event: KeyboardEvent): boolean {
  const asked = event.code === 'Space' && event.ctrlKey
  const handle = asked ? () => open(true) : current.value ? listKeys[event.key] : undefined
  if (!handle || (!asked && event.shiftKey)) return false
  event.preventDefault()
  event.stopPropagation()
  handle()
  return true
}

defineExpose({ handleKey, open, close })
</script>

<template>
  <p v-if="shownProblem && !items.length" class="field-assist__problem text-warning" role="status">
    {{ shownProblem }}
  </p>
  <CompletionList
    v-if="items.length"
    :items="items"
    :selected="selected"
    :description="description"
    :row="0"
    :column="column"
    :scroll-left="0"
    @pick="pick"
  />
</template>

<style scoped>
.field-assist__problem {
  margin-top: 4px;
  font-size: 12px;
}
</style>
