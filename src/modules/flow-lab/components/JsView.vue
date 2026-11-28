<script setup lang="ts">
import { computed, onScopeDispose } from 'vue'
import { createTypeClient, RecordKind, type RunRecord } from '../js'
import JsEditor from './JsEditor.vue'
import JsVariables from './JsVariables.vue'
import JsWatchers from './JsWatchers.vue'
import { useJsRun } from './useJsRun'
import { useTypeCheck } from './useTypeCheck'

/** How many results of one line are shown beside it: a loop produces many. */
const SHOWN_PER_LINE = 5

const { isWaiting, code, mocks, output, problem, mockProblems, defaults, run, hasMocks, clearMocks, loadSample } =
  useJsRun()

// One TypeScript worker for both the completion and the type errors.
const types = createTypeClient()
onScopeDispose(() => types.dispose())
const typeProblems = useTypeCheck(types, code)
const lineAt = (position: number) => code.value.slice(0, position).split('\n').length

const problems = computed<RunRecord[]>(() => {
  const failures = output.value.records.filter(record => record.kind === RecordKind.Error)
  return problem.value ? [{ kind: RecordKind.Error, ...problem.value, text: problem.value.message }] : failures
})
const errorLines = computed(() => new Set(problems.value.map(item => item.line)))
const logs = computed(() => output.value.records.filter(record => record.kind === RecordKind.Log))

interface LineNote {
  text: string
  kind?: RecordKind
}

const notes = computed<LineNote[]>(() => {
  const byLine = new Map<number, RunRecord[]>()
  // While the code cannot be run, errors of the last run no longer belong to these lines.
  const records = problem.value
    ? [...output.value.records.filter(record => record.kind !== RecordKind.Error), ...problems.value]
    : output.value.records
  for (const record of records) byLine.set(record.line, [...(byLine.get(record.line) ?? []), record])
  return code.value.split('\n').map((_, index) => {
    const found = byLine.get(index + 1)
    if (!found) return { text: '' }
    const failure = found.find(record => record.kind === RecordKind.Error)
    if (failure) return { text: failure.text, kind: failure.kind }
    const shown = found.slice(-SHOWN_PER_LINE).map(record => record.text)
    const hidden = found.length - shown.length
    const { kind } = found[found.length - 1]
    return { text: `${hidden ? `…ще ${hidden}, ` : ''}${shown.join(', ')}`, kind }
  })
})
</script>

<template>
  <section aria-label="Код">
    <div class="code__bar">
      <VBtn size="small" color="primary" variant="flat" prepend-icon="mdi-play" @click="run">Запустити</VBtn>
      <VBtn size="small" variant="text" :disabled="!hasMocks" @click="clearMocks">Скинути тимчасові значення</VBtn>
      <VBtn size="small" variant="text" @click="loadSample">Вставити приклад</VBtn>
      <span class="text-caption text-medium-emphasis">
        JavaScript і Vue; виконується під час набору. Ctrl + пробіл — підказки
      </span>
    </div>

    <div class="code">
      <JsEditor v-model="code" :error-lines="errorLines" :type-problems="typeProblems" :types="types" @commit="run" />
      <ol class="code__notes" aria-label="Результати">
        <li v-for="(note, index) in notes" :key="index" class="code__note" :title="note.text">
          <span :class="note.kind && `code__note--${note.kind}`">{{ note.text }}</span>
        </li>
      </ol>
    </div>

    <p v-if="isWaiting" class="text-warning text-caption" role="status">
      Код чекає на проміс, який ще не завершився: показано те, що виконано до нього.
    </p>

    <ul v-if="problems.length" class="text-error text-caption code__list" role="alert">
      <li v-for="(item, index) in problems" :key="index">
        <template v-if="item.line">Рядок {{ item.line }}: </template>{{ item.text }}
      </li>
    </ul>

    <section v-if="typeProblems.length && !problem" aria-label="Помилки типів">
      <ul class="text-warning text-caption code__list">
        <li v-for="(item, index) in typeProblems" :key="index">
          Рядок {{ lineAt(item.from) }}, тип: {{ item.message }}
        </li>
      </ul>
    </section>

    <JsVariables
      :variables="output.variables"
      :mocks="mocks"
      :problems="mockProblems"
      :defaults="defaults"
      @mock="(name, value) => (mocks[name] = value)"
      @unmock="name => delete mocks[name]"
    />
    <JsWatchers :watchers="output.watchers" :code="code" />

    <section v-if="logs.length" aria-label="Консоль">
      <h2 class="text-subtitle-2 mb-1">Консоль</h2>
      <ul class="code__list code__console">
        <li v-for="(item, index) in logs" :key="index">{{ item.text }}</li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.code__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
/* The editor grows with the text, so a result stays beside its line without any scroll syncing. */
.code {
  --code-line: 20px;
  --code-padding: 8px;
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  margin-bottom: 8px;
  border-radius: 6px;
  background: rgba(var(--v-theme-on-surface), 0.05);
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 13px;
}
.code__notes {
  min-width: 0;
  padding: var(--code-padding) 12px;
  list-style: none;
  border-left: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}
.code__note {
  height: var(--code-line);
  line-height: var(--code-line);
  overflow: hidden;
  white-space: pre;
  text-overflow: ellipsis;
}
.code__note--value {
  color: rgb(var(--v-theme-success));
}
.code__note--log {
  color: rgb(var(--v-theme-primary));
}
.code__note--error {
  color: rgb(var(--v-theme-error));
}
.code__list {
  list-style: none;
  margin-bottom: 8px;
}
.code__console {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
  white-space: pre-wrap;
}
</style>
