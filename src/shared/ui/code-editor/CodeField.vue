<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { scopedTypeClient, sharedTypeClient, type CodeScope, type CompletionItem } from '../../lib/js-language'
import FieldAssist from './FieldAssist.vue'

/**
 * A text field for one line of JavaScript, with TypeScript's suggestions and type errors when `scope` says what
 * surrounds the code. Without a scope it is an ordinary field. Other attributes go to the field.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ modelValue: string; scope?: CodeScope | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; commit: [] }>()

const root = ref<HTMLElement>()
const assist = ref<InstanceType<typeof FieldAssist>>()
const position = ref(0)
const isFocused = ref(false)
const client = computed(() =>
  isFocused.value && props.scope ? scopedTypeClient(sharedTypeClient(), props.scope) : null,
)

const input = () => root.value?.querySelector('input') ?? null
const readCursor = () => (position.value = input()?.selectionStart ?? props.modelValue.length)

const edit = (value: string) => {
  emit('update:modelValue', value ?? '')
  readCursor()
  assist.value?.open()
}
const insert = async ({ from, to, insert: text }: CompletionItem) => {
  const value = props.modelValue
  emit('update:modelValue', value.slice(0, from) + text + value.slice(to))
  await nextTick()
  input()?.setSelectionRange(from + text.length, from + text.length)
  readCursor()
}
const onFocus = () => {
  isFocused.value = true
  readCursor()
}
const onBlur = () => {
  isFocused.value = false
  emit('commit')
}
const onKeydown = (event: KeyboardEvent) => {
  if (assist.value?.handleKey(event)) return
  if (event.key === 'Enter') emit('commit')
}
const onKeyup = (event: KeyboardEvent) => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') assist.value?.close()
  readCursor()
}
</script>

<template>
  <div ref="root" class="code-field">
    <VTextField
      v-bind="$attrs"
      :model-value="modelValue"
      variant="outlined"
      density="compact"
      hide-details="auto"
      spellcheck="false"
      autocomplete="off"
      @update:model-value="edit"
      @focus="onFocus"
      @blur="onBlur"
      @keydown="onKeydown"
      @keyup="onKeyup"
      @click="readCursor"
    >
      <template v-if="$slots['append-inner']" #append-inner>
        <slot name="append-inner" />
      </template>
    </VTextField>
    <FieldAssist v-if="client" ref="assist" :client="client" :text="modelValue" :position="position" @pick="insert" />
  </div>
</template>

<style scoped>
.code-field {
  /* The list of suggestions is placed one "line" below the top: the height of the field. */
  --code-padding: 0px;
  --code-line: 40px;
  position: relative;
}
</style>
