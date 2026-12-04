<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { JsEditor, LineNumbers, useTypeCheck } from '../../../../../shared/ui/code-editor'
import { scopedTypeClient, type CodeScope, type TypeClient } from '../../../../../shared/lib/js-language'

/** The editor of one script. Made anew for another script, so Undo and the type check never mix two. */
const props = defineProps<{
  types: TypeClient
  scope: CodeScope
  /** What failed while running, by line. */
  errors: ReadonlyMap<number, string>
  /** The line asked for, and a number that changes with every request. */
  line: number
  jump: number
}>()
defineEmits<{ apply: []; point: [name: string | null] }>()
const text = defineModel<string>({ required: true })

const scoped = scopedTypeClient(props.types, props.scope)
const typeProblems = useTypeCheck(scoped, text)
const activeLine = ref(1)
const editor = ref<InstanceType<typeof JsEditor>>()
const goTo = (line: number) => editor.value?.goTo(line)
const lineCount = computed(() => text.value.split('\n').length)
const lineAt = (position: number) => text.value.slice(0, position).split('\n').length
const goToAsked = async () => {
  if (!props.jump || !props.line) return
  await nextTick()
  goTo(props.line)
}
watch(() => props.jump, goToAsked)
onMounted(goToAsked)
</script>

<template>
  <div class="script-editor">
    <div class="script-editor__code">
      <LineNumbers :count="lineCount" :active-line="activeLine" @pick="goTo" />
      <JsEditor
        ref="editor"
        v-model="text"
        :errors="errors"
        :type-problems="typeProblems"
        :types="scoped"
        :active-line="activeLine"
        @line="activeLine = $event"
        @commit="$emit('apply')"
        @point="$emit('point', $event)"
      />
    </div>
    <ul v-if="typeProblems.length" class="script-editor__problems text-warning" aria-label="Type errors">
      <li v-for="(problem, index) in typeProblems" :key="index">
        <button type="button" @click="goTo(lineAt(problem.from))">Line {{ lineAt(problem.from) }}</button>
        {{ problem.message }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
.script-editor__code {
  --code-line: 20px;
  --code-padding: 8px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  /* Room below the last line for the list of suggestions. */
  min-height: 160px;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 13px;
}
.script-editor__problems {
  padding: 4px 12px 8px;
  list-style: none;
  font-size: 12px;
}
.script-editor__problems button {
  margin-right: 6px;
  text-decoration: underline;
}
</style>
