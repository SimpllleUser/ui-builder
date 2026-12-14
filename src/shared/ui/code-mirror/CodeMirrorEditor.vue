<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { acceptCompletion, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { javascript } from '@codemirror/lang-javascript'
import { bracketMatching, indentOnInput } from '@codemirror/language'
import { setDiagnostics } from '@codemirror/lint'
import { EditorState, Prec } from '@codemirror/state'
import { EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view'
import type { TypeClient, TypeProblem } from '../../lib/js-language'
import { syntaxColors } from './extensions/highlight'
import { pointedName } from './extensions/pointedName'
import { diagnosticsOf } from './extensions/problems'
import { editorTheme } from './extensions/theme'
import { typeHelp } from './extensions/typeHelp'

const TAB_SIZE = 2

const props = defineProps<{
  /** Errors of the run, by one-based line. */
  errors: ReadonlyMap<number, string>
  typeProblems: TypeProblem[]
  types: TypeClient
}>()
const emit = defineEmits<{ commit: []; line: [line: number]; point: [name: string | null] }>()
const text = defineModel<string>({ required: true })

const host = ref<HTMLElement>()
let view: EditorView | undefined

const commit = () => {
  emit('commit')
  return true
}
const cursorLine = ({ doc, selection }: EditorState) => doc.lineAt(selection.main.head).number

const reportChanges = EditorView.updateListener.of(({ docChanged, startState, state }) => {
  if (docChanged) text.value = state.doc.toString()
  if (cursorLine(startState) !== cursorLine(state)) emit('line', cursorLine(state))
})

const createState = () =>
  EditorState.create({
    doc: text.value,
    extensions: [
      lineNumbers({
        domEventHandlers: {
          click: (editor, block) => {
            goTo(editor.state.doc.lineAt(block.from).number)
            return true
          },
        },
      }),
      highlightActiveLine(),
      highlightActiveLineGutter(),
      history(),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      EditorState.tabSize.of(TAB_SIZE),
      EditorView.contentAttributes.of({ 'aria-label': 'JavaScript' }),
      // Before the standard keys, where Mod-Enter starts a new line.
      Prec.high(
        keymap.of([
          { key: 'Mod-Enter', run: commit },
          { key: 'Ctrl-Enter', run: commit },
          { key: 'Tab', run: acceptCompletion },
        ]),
      ),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
      javascript(),
      syntaxColors,
      typeHelp(props.types),
      pointedName(name => emit('point', name)),
      editorTheme,
      reportChanges,
    ],
  })

const showProblems = () => {
  if (!view) return
  view.dispatch(setDiagnostics(view.state, diagnosticsOf(view.state.doc, props.typeProblems, props.errors)))
}

/** Puts the cursor on a line and brings it into view. */
const goTo = (line: number) => {
  if (!view) return
  const { doc } = view.state
  const position = doc.line(Math.min(Math.max(line, 1), doc.lines)).from
  view.dispatch({ selection: { anchor: position }, effects: EditorView.scrollIntoView(position, { y: 'center' }) })
  view.focus()
}
defineExpose({ goTo })

onMounted(() => {
  view = new EditorView({ state: createState(), parent: host.value })
  showProblems()
})
onBeforeUnmount(() => view?.destroy())

// Text set from outside; what was typed here is already in the editor.
watch(text, next => {
  if (!view || next === view.state.doc.toString()) return
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: next } })
})
watch([() => props.typeProblems, () => props.errors], showProblems)
</script>

<template>
  <div ref="host" class="code-mirror" />
</template>

<style scoped>
.code-mirror {
  min-width: 0;
}
</style>
