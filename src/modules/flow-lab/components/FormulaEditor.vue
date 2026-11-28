<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { completeFormula, SuggestionKind, type ErrorRange, type Suggestion } from '../formula'
import { useFlowContext } from '../model/flowContext'
import type { SchemaIssue } from '../model/validate'
import FormulaView from './FormulaView.vue'

const props = defineProps<{ issue?: SchemaIssue; label?: string; noAutofocus?: boolean }>()
const emit = defineEmits<{ commit: [] }>()
const draft = defineModel<string>({ required: true })
const flow = useFlowContext()

const ICONS: Record<SuggestionKind, string> = {
  [SuggestionKind.Function]: 'mdi-function-variant',
  [SuggestionKind.Data]: 'mdi-database-outline',
  [SuggestionKind.Constant]: 'mdi-lock-outline',
}

const input = ref<HTMLInputElement>()
const cursor = ref(draft.value.length)
const scrollLeft = ref(0)
const isListOpen = ref(false)
const selected = ref(0)

const completion = computed(() => completeFormula(draft.value, cursor.value, flow.symbols.value, flow.registry))
const suggestions = computed(() => (isListOpen.value ? completion.value.suggestions : []))
watch(completion, () => (selected.value = 0))

const list = ref<HTMLElement>()
// The list is one line, so the selected suggestion has to be scrolled into sight.
watch(
  selected,
  () => list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
  { flush: 'post' },
)

const errorRange = computed<ErrorRange | undefined>(() =>
  props.issue ? { start: props.issue.start ?? 0, end: props.issue.end ?? draft.value.length } : undefined,
)

/** Keeps the cursor position and the drawn text in step with the input. */
const sync = () => {
  cursor.value = input.value?.selectionStart ?? draft.value.length
  scrollLeft.value = input.value?.scrollLeft ?? 0
}
const type = () => {
  draft.value = input.value?.value ?? ''
  isListOpen.value = true
  sync()
}
const insert = async (suggestion: Suggestion) => {
  const { from, to } = completion.value
  draft.value = draft.value.slice(0, from) + suggestion.insert + draft.value.slice(to)
  const position = from + suggestion.insert.length
  await nextTick()
  input.value?.focus()
  input.value?.setSelectionRange(position, position)
  sync()
}
const move = (step: number) => {
  const count = suggestions.value.length
  selected.value = (selected.value + step + count) % count
}

const onKeydown = (event: KeyboardEvent) => {
  const current = suggestions.value[selected.value]
  if (!current) {
    if (event.key === 'Enter') emit('commit')
    return
  }
  const handlers: Record<string, () => void> = {
    Enter: () => insert(current),
    Tab: () => insert(current),
    ArrowUp: () => move(-1),
    ArrowDown: () => move(1),
    Escape: () => (isListOpen.value = false),
  }
  const handle = event.shiftKey ? undefined : handlers[event.key]
  if (!handle) return
  event.preventDefault()
  // Inside a dialog Esc and Tab must not also close it or move its focus.
  event.stopPropagation()
  handle()
}

onMounted(() => {
  if (!props.noAutofocus) input.value?.focus()
})
</script>

<template>
  <div>
    <div class="editor flow-field" :class="{ 'flow-field--invalid': issue }">
      <div class="editor__mirror" aria-hidden="true">
        <FormulaView
          :style="{ display: 'inline-block', transform: `translateX(-${scrollLeft}px)` }"
          :formula="draft"
          :error="errorRange"
          is-overlay
        />
      </div>
      <input
        ref="input"
        class="editor__input"
        :value="draft"
        :aria-label="label ?? 'Формула'"
        :aria-invalid="!!issue"
        autocomplete="off"
        spellcheck="false"
        @input="type"
        @keydown="onKeydown"
        @keyup="sync"
        @click="sync"
        @scroll="sync"
      />
    </div>
    <p v-if="issue" class="text-error text-caption" role="alert">{{ issue.message }}</p>
    <div v-if="suggestions.length" ref="list" class="editor__suggestions" role="listbox" aria-label="Підказки">
      <VTooltip
        v-for="(suggestion, index) in suggestions"
        :key="suggestion.label"
        :disabled="!suggestion.description"
        :text="suggestion.description"
        location="bottom"
      >
        <template #activator="{ props: tooltip }">
          <VChip
            v-bind="tooltip"
            size="small"
            role="option"
            :aria-selected="index === selected"
            :prepend-icon="ICONS[suggestion.kind]"
            :variant="index === selected ? 'flat' : 'tonal'"
            :color="index === selected ? 'primary' : undefined"
            @mousedown.prevent
            @click="insert(suggestion)"
          >
            {{ suggestion.detail ?? suggestion.label }}
          </VChip>
        </template>
      </VTooltip>
    </div>
  </div>
</template>

<style scoped>
.editor {
  position: relative;
  height: 32px;
}
.editor__mirror,
.editor__input {
  position: absolute;
  inset: 0;
  padding: 0 8px;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: var(--flow-font-size, 12px);
  line-height: 32px;
  white-space: pre;
}
/* The copy has to be exactly as wide as the text of the input, or the caret drifts away from it. Dialogs and cards
   add letter spacing that an input does not inherit. */
.editor__mirror,
.editor__mirror :deep(.formula),
.editor__input {
  letter-spacing: normal;
  word-spacing: normal;
}
.editor__mirror {
  overflow: hidden;
}
.editor__mirror :deep(.formula) {
  line-height: 32px;
}
/* The text of the input is invisible; the coloured copy underneath is what is read. */
.editor__input {
  width: 100%;
  background: transparent;
  color: transparent;
  caret-color: rgb(var(--v-theme-on-surface));
  outline: none;
}
.editor__suggestions {
  display: flex;
  gap: 4px;
  padding: 6px 0 2px;
  overflow-x: auto;
}
.editor__suggestions > * {
  flex-shrink: 0;
}
</style>
