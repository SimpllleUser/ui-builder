<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  CompletionKind,
  deletePair,
  highlightJs,
  markRanges,
  newLine,
  shiftLines,
  toggleComment,
  typePair,
  type CompletionItem,
  type TextEdit,
  type TypeClient,
  type TypeProblem,
} from '../../../../../shared/lib/js-language'
import { useHover } from '../model/useHover'
import { useTypeCompletion } from '../model/useTypeCompletion'

const INDENT = '  '
const MOVING_KEYS: ReadonlySet<string> = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'])
const ICONS: Record<CompletionKind, string> = {
  [CompletionKind.Method]: 'mdi-cube-outline',
  [CompletionKind.Property]: 'mdi-key-variant',
  [CompletionKind.Variable]: 'mdi-variable',
  [CompletionKind.Function]: 'mdi-function-variant',
  [CompletionKind.Keyword]: 'mdi-code-tags',
  [CompletionKind.Type]: 'mdi-shape-outline',
}

const props = defineProps<{
  /** Errors of the run, by one-based line. */
  errors: ReadonlyMap<number, string>
  typeProblems: TypeProblem[]
  types: TypeClient
  /** One-based, highlighted together with its result. */
  activeLine: number
}>()
const emit = defineEmits<{ commit: []; line: [line: number] }>()
const text = defineModel<string>({ required: true })

const field = ref<HTMLTextAreaElement>()
const cursor = ref(0)
const scrollLeft = ref(0)
const lines = computed(() => markRanges(highlightJs(text.value), props.typeProblems))
const {
  items: suggestions,
  selected,
  current,
  description,
  open,
  close,
  move,
} = useTypeCompletion(props.types, text, cursor)

const {
  hover,
  move: onMouseMove,
  hide: hideHover,
} = useHover({
  client: props.types,
  field,
  text,
  typeProblems: () => props.typeProblems,
  runErrors: () => props.errors,
})

const list = ref<HTMLElement>()
const popup = ref<HTMLElement>()
watch(selected, () => list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }), {
  flush: 'post',
})
// Near the bottom of the window the list would open out of sight.
watch(suggestions, () => popup.value?.scrollIntoView({ block: 'nearest' }), { flush: 'post' })

const anchor = computed(() => {
  const before = text.value.slice(0, current.value?.from ?? cursor.value).split('\n')
  return { row: before.length - 1, column: before[before.length - 1].length }
})

const sync = () => {
  cursor.value = field.value?.selectionStart ?? 0
  scrollLeft.value = field.value?.scrollLeft ?? 0
}
const reportLine = () => emit('line', text.value.slice(0, cursor.value).split('\n').length)
// Only after the cursor moves, so a line chosen from outside is not overridden by an old position.
watch(cursor, reportLine)

/** Puts the cursor on a line and brings it into view. */
const goTo = (line: number) => {
  const input = field.value
  if (!input) return
  const position = text.value
    .split('\n')
    .slice(0, line - 1)
    .join('\n').length
  input.focus({ preventScroll: true })
  input.setSelectionRange(position + (line > 1 ? 1 : 0), position + (line > 1 ? 1 : 0))
  close()
  sync()
  reportLine()
  input.closest('.editor')?.querySelectorAll('.editor__line')[line - 1]?.scrollIntoView({ block: 'center' })
}
defineExpose({ goTo })

/** Set while the editor itself writes, so that it does not open the completion for its own text. */
let isReplacing = false
const type = () => {
  text.value = field.value?.value ?? ''
  sync()
  if (!isReplacing) open()
}
const replace = async (inserted: string, from?: number, to?: number) => {
  const input = field.value
  if (!input) return
  input.setSelectionRange(from ?? input.selectionStart, to ?? input.selectionEnd)
  isReplacing = true
  // Deprecated, but still the only way to change a field so that Ctrl/⌘+Z can take it back.
  const isTyped = document.execCommand(inserted ? 'insertText' : 'delete', false, inserted)
  if (!isTyped) input.setRangeText(inserted, input.selectionStart, input.selectionEnd, 'end')
  isReplacing = false
  text.value = input.value
  await nextTick()
  sync()
}
const insert = (item: CompletionItem) => {
  close()
  field.value?.focus()
  return replace(item.insert, item.from, item.to)
}
/** Writes an edit worked out from the text, or only moves the cursor. */
const apply = async ({ from, to, text: inserted, selectionStart, selectionEnd }: TextEdit) => {
  if (inserted || from !== to) await replace(inserted, from, to)
  field.value?.setSelectionRange(selectionStart, selectionEnd)
  sync()
}
const editWith = (work: (code: string, start: number, end: number) => TextEdit | null): (() => void) | undefined => {
  const input = field.value
  if (!input) return undefined
  const edit = work(text.value, input.selectionStart, input.selectionEnd)
  if (!edit) return undefined
  return () => {
    close()
    apply(edit)
  }
}
/** Tab moves selected lines instead of replacing them; with nothing to move out, Shift+Tab leaves as usual. */
const shift = (isOutdent: boolean) => {
  const input = field.value
  if (!isOutdent && input && input.selectionStart === input.selectionEnd) return () => replace(INDENT)
  return editWith((code, start, end) => shiftLines(code, start, end, isOutdent))
}

const listKeys: Record<string, () => void> = {
  Enter: () => current.value && insert(current.value),
  Tab: () => current.value && insert(current.value),
  ArrowUp: () => move(-1),
  ArrowDown: () => move(1),
  Escape: close,
}

const editorKey = (event: KeyboardEvent): (() => void) | undefined => {
  const isCommand = event.ctrlKey || event.metaKey
  if (event.key === 'Enter' && isCommand) return () => (close(), emit('commit'))
  if (event.code === 'Space' && event.ctrlKey)
    return () => {
      sync()
      open(true)
    }
  if (isCommand && event.code === 'Slash') return editWith(toggleComment)
  // Before the check below: on some layouts brackets are typed with Alt, which Windows reports with Ctrl.
  if (!event.metaKey && (!event.ctrlKey || event.altKey) && !event.isComposing && event.key.length === 1) {
    const paired = editWith((code, start, end) => typePair(code, start, end, event.key))
    if (paired) return paired
  }
  if (isCommand || event.altKey) return undefined
  if (event.key === 'Backspace') return editWith(deletePair)
  if (event.key === 'Tab' && event.shiftKey) return shift(true)
  if (event.shiftKey) return undefined
  if (current.value && listKeys[event.key]) return listKeys[event.key]
  if (event.key === 'Enter') return editWith(newLine)
  if (event.key === 'Tab') return shift(false)
  return undefined
}

const onKeydown = (event: KeyboardEvent) => {
  hideHover()
  const handle = editorKey(event)
  if (!handle) return
  event.preventDefault()
  handle()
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
      @mouseleave="hideHover"
    />
    <div
      v-if="hover && !suggestions.length"
      class="editor__hover"
      role="tooltip"
      :style="{
        top: `calc(var(--code-padding) + ${hover.row + 1} * var(--code-line))`,
        left: `max(0px, min(calc(12px + ${hover.column}ch - ${scrollLeft}px), 100% - 420px))`,
      }"
    >
      <div v-if="hover.runError" class="text-error">{{ hover.runError }}</div>
      <div v-for="message in hover.typeErrors" :key="message" class="text-warning">{{ message }}</div>
      <div v-if="hover.type">{{ hover.type }}</div>
      <div v-if="hover.documentation" class="editor__hover-docs">{{ hover.documentation }}</div>
    </div>
    <div
      v-if="suggestions.length"
      ref="popup"
      class="editor__popup"
      :style="{
        top: `calc(var(--code-padding) + ${anchor.row + 1} * var(--code-line))`,
        left: `max(0px, min(calc(12px + ${anchor.column}ch - ${scrollLeft}px), 100% - var(--popup-width)))`,
      }"
    >
      <ul ref="list" class="editor__options" role="listbox" aria-label="Підказки">
        <li
          v-for="(suggestion, index) in suggestions"
          :key="suggestion.label"
          class="editor__option"
          role="option"
          :aria-selected="index === selected"
          @mousedown.prevent
          @click="insert(suggestion)"
        >
          <VIcon :icon="ICONS[suggestion.kind]" size="14" />
          <span>{{ suggestion.label }}</span>
        </li>
      </ul>
      <div v-if="description" class="editor__description">
        <div>{{ description.signature }}</div>
        <p v-if="description.documentation">{{ description.documentation }}</p>
      </div>
    </div>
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
/* Only to be read: the mouse goes through it to the code. */
.editor__hover {
  position: absolute;
  z-index: 2;
  width: max-content;
  max-width: min(420px, 100%);
  max-height: 200px;
  overflow: hidden;
  padding: 4px 8px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.25);
  border-radius: 6px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  pointer-events: none;
}
.editor__hover-docs {
  opacity: 0.7;
}
.editor__popup {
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
.editor__options {
  max-height: 180px;
  overflow-y: auto;
  list-style: none;
}
.editor__description {
  max-height: 100px;
  overflow-y: auto;
  padding: 4px 8px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.15);
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.editor__description p {
  opacity: 0.7;
}
.editor__option {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  cursor: pointer;
}
.editor__option[aria-selected='true'] {
  background: rgba(var(--v-theme-primary), 0.28);
}
</style>
