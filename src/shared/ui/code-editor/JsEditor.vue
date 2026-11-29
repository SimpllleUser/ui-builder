<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { highlightJs, markRanges, type TypeClient, type TypeProblem } from '../../lib/js-language'
import { useEditorKeys } from './useEditorKeys'
import { useHover } from './useHover'
import { useTypeCompletion } from './useTypeCompletion'
import CompletionList from './CompletionList.vue'
import EditorHoverCard from './EditorHoverCard.vue'

const MOVING_KEYS: ReadonlySet<string> = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'])

const props = defineProps<{
  /** Errors of the run, by one-based line. */
  errors: ReadonlyMap<number, string>
  typeProblems: TypeProblem[]
  types: TypeClient
  /** One-based, highlighted together with its result. */
  activeLine: number
}>()
const emit = defineEmits<{ commit: []; line: [line: number]; point: [name: string | null] }>()
const text = defineModel<string>({ required: true })

const field = ref<HTMLTextAreaElement>()
const cursor = ref(0)
const scrollLeft = ref(0)
const lines = computed(() => markRanges(highlightJs(text.value), props.typeProblems))
const completion = useTypeCompletion(props.types, text, cursor)
const { items: suggestions, selected, current, description, close } = completion
const {
  hover,
  move: onMouseMove,
  hide: hideHover,
  leave: leaveText,
} = useHover({
  client: props.types,
  field,
  text,
  typeProblems: () => props.typeProblems,
  runErrors: () => props.errors,
  onName: name => emit('point', name),
})

const anchor = computed(() => {
  const before = text.value.slice(0, current.value?.from ?? cursor.value).split('\n')
  return { row: before.length - 1, column: before[before.length - 1].length }
})

const sync = () => {
  cursor.value = field.value?.selectionStart ?? 0
  scrollLeft.value = field.value?.scrollLeft ?? 0
}
const { type, insert, handleKey } = useEditorKeys({ field, text, completion, sync, commit: () => emit('commit') })

const reportLine = () => emit('line', text.value.slice(0, cursor.value).split('\n').length)
// Only after the cursor moves, so a line chosen from outside is not overridden by an old position.
watch(cursor, reportLine)

/** Puts the cursor on a line and brings it into view. */
const goTo = (line: number) => {
  const input = field.value
  if (!input) return
  const before = text.value.split('\n').slice(0, line - 1)
  const position = before.reduce((total, item) => total + item.length + 1, 0)
  input.focus({ preventScroll: true })
  input.setSelectionRange(position, position)
  close()
  sync()
  reportLine()
  input.closest('.editor')?.querySelectorAll('.editor__line')[line - 1]?.scrollIntoView({ block: 'center' })
}
defineExpose({ goTo })

const onKeydown = (event: KeyboardEvent) => {
  hideHover()
  handleKey(event)
}
const onKeyup = (event: KeyboardEvent) => {
  if (MOVING_KEYS.has(event.key)) close()
  sync()
}
const onClick = () => {
  close()
  sync()
}
</script>

<template>
  <div class="editor">
    <div class="editor__mirror" aria-hidden="true">
      <div :style="{ transform: `translateX(-${scrollLeft}px)` }">
        <div
          v-for="(parts, row) in lines"
          :key="row"
          class="editor__line"
          :class="{ 'editor__line--active': row + 1 === activeLine }"
        >
          <span :class="{ 'editor__line--error': errors.has(row + 1) }">
            <span
              v-for="(part, index) in parts"
              :key="index"
              :class="[`editor__${part.kind}`, { 'editor__type-error': part.isMarked }]"
              >{{ part.text }}</span
            >
          </span>
        </div>
      </div>
    </div>
    <textarea
      ref="field"
      class="editor__input"
      :value="text"
      :rows="lines.length + 1"
      wrap="off"
      aria-label="JavaScript"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      @input="type"
      @keydown="onKeydown"
      @keyup="onKeyup"
      @click="onClick"
      @scroll="(sync(), hideHover())"
      @blur="close"
      @mousemove="onMouseMove"
      @mouseleave="leaveText"
    />
    <EditorHoverCard v-if="hover && !suggestions.length" :hover="hover" :scroll-left="scrollLeft" />
    <CompletionList
      v-if="suggestions.length"
      :items="suggestions"
      :selected="selected"
      :description="description"
      :row="anchor.row"
      :column="anchor.column"
      :scroll-left="scrollLeft"
      @pick="insert"
    />
  </div>
</template>

<style scoped>
.editor {
  position: relative;
  min-width: 0;
}
/* The same focus mark as the other fields, in place of the editor-wide ring. */
.editor:focus-within {
  box-shadow: inset 0 -2px 0 rgb(var(--v-theme-primary));
}
/* The text of the field is invisible and the coloured copy under it is read, so both must be laid out alike. */
.editor__mirror,
.editor__input {
  padding: var(--code-padding) 12px;
  font: inherit;
  line-height: var(--code-line);
  font-variant-ligatures: none;
  letter-spacing: normal;
  word-spacing: normal;
  white-space: pre;
  tab-size: 2;
}
.editor__mirror {
  position: absolute;
  inset: 0;
  overflow: hidden;
}
.editor__line {
  height: var(--code-line);
}
.editor__line--active {
  margin: 0 -12px;
  padding: 0 12px;
  background: rgba(var(--v-theme-on-surface), 0.09);
}
.editor__line--error {
  text-decoration: underline wavy rgb(var(--v-theme-error));
  text-underline-offset: 3px;
}
.editor__type-error {
  text-decoration: underline wavy rgb(var(--v-theme-warning));
  text-underline-offset: 3px;
}
.editor__keyword {
  color: rgb(var(--v-theme-warning));
}
.editor__literal {
  color: rgb(var(--v-theme-success));
}
.editor__vue {
  color: rgb(var(--v-theme-primary));
  font-weight: 700;
}
.editor__comment {
  color: rgba(var(--v-theme-on-surface), 0.5);
  font-style: italic;
}
.editor__input {
  position: relative;
  display: block;
  width: 100%;
  resize: none;
  overflow: auto hidden;
  background: transparent;
  color: transparent;
  caret-color: rgb(var(--v-theme-on-surface));
}
.editor__input:focus-visible {
  outline: none;
}
</style>
