<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { createTypeClient } from '../../../../../shared/lib/js-language'
import { RecordKind } from '../../../../../shared/lib/js-sandbox'
import { SAMPLE_CODE } from '../model/sample'
import JsEditor from './JsEditor.vue'
import JsScenarios from './JsScenarios.vue'
import JsSnippetBar from './JsSnippetBar.vue'
import JsTimeline from './JsTimeline.vue'
import JsVariables from './JsVariables.vue'
import JsWatchers from './JsWatchers.vue'
import { useJsRun } from '../model/useJsRun'
import { useLineNotes } from '../model/useLineNotes'
import { useSnippets } from '../model/useSnippets'
import { useTypeCheck } from '../model/useTypeCheck'
import './field.css'

/** False while another tab of the page is shown. */
const props = defineProps<{ isActive: boolean }>()

const { library, active, code, select, add, rename, remove, removed, restore, saveScenario, removeScenario } =
  useSnippets()
const snippetId = computed(() => active.value.id)
const { isWaiting, mocks, output, problem, mockProblems, defaults, run, stop, resume, hasMocks, clearMocks, setMocks } =
  useJsRun(code, snippetId)
watch(
  () => props.isActive,
  isActive => (isActive ? resume() : stop()),
)

// One TypeScript worker for the completion, the hover and the type errors.
const types = createTypeClient()
onScopeDispose(() => types.dispose())
const typeProblems = useTypeCheck(types, code)

const { notes, problems } = useLineNotes(code, output, problem)
const errors = computed(() => new Map(problems.value.map(item => [item.line, item.text])))
const logs = computed(() => output.value.records.filter(record => record.kind === RecordKind.Log))

const activeLine = ref(1)
const editor = ref<InstanceType<typeof JsEditor>>()
const goTo = (line: number) => editor.value?.goTo(line)
const lineAt = (position: number) => code.value.slice(0, position).split('\n').length
</script>

<template>
  <section aria-label="Код">
    <JsSnippetBar
      :snippets="library.snippets"
      :active="active"
      :removed="removed"
      @select="select"
      @add="add('Фрагмент', '')"
      @sample="add('Приклад', SAMPLE_CODE)"
      @rename="rename"
      @remove="remove"
      @restore="restore"
    />
    <div class="code__bar">
      <VBtn size="small" color="primary" variant="flat" prepend-icon="mdi-play" @click="run">Запустити</VBtn>
      <VBtn size="small" variant="text" :disabled="!hasMocks" @click="clearMocks">Скинути тимчасові значення</VBtn>
      <span class="text-caption text-medium-emphasis">
        JavaScript і Vue; виконується під час набору. Ctrl + пробіл — підказки
      </span>
    </div>

    <JsScenarios
      :scenarios="active.scenarios"
      :mocks="mocks"
      :has-mocks="hasMocks"
      @apply="setMocks"
      @save="saveScenario($event, mocks)"
      @remove="removeScenario"
    />

    <div class="code">
      <ol class="code__numbers" aria-hidden="true">
        <li
          v-for="(_, index) in notes"
          :key="index"
          class="code__number"
          :class="{ 'code__row--active': index + 1 === activeLine }"
          @click="goTo(index + 1)"
        >
          {{ index + 1 }}
        </li>
      </ol>
      <JsEditor
        :key="snippetId"
        ref="editor"
        v-model="code"
        :errors="errors"
        :type-problems="typeProblems"
        :types="types"
        :active-line="activeLine"
        @line="activeLine = $event"
        @commit="run"
      />
      <ol class="code__notes" aria-label="Результати">
        <li
          v-for="(note, index) in notes"
          :key="index"
          class="code__note"
          :class="{ 'code__row--active': index + 1 === activeLine }"
          :title="note.text"
          @click="goTo(index + 1)"
        >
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
    <JsWatchers :watchers="output.watchers" :code="code" @line="goTo" />
    <JsTimeline :steps="output.timeline" :code="code" @line="goTo" />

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
  grid-template-columns: auto minmax(0, 3fr) minmax(0, 2fr);
  margin-bottom: 8px;
  border-radius: 6px;
  background: rgba(var(--v-theme-on-surface), 0.05);
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 13px;
}
.code__numbers {
  padding: var(--code-padding) 0;
  list-style: none;
  text-align: right;
  user-select: none;
  border-right: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}
.code__number {
  min-width: 36px;
  height: var(--code-line);
  padding: 0 8px;
  line-height: var(--code-line);
  color: rgba(var(--v-theme-on-surface), 0.4);
  cursor: pointer;
}
.code__row--active {
  background: rgba(var(--v-theme-on-surface), 0.09);
}
.code__number.code__row--active {
  color: rgb(var(--v-theme-on-surface));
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
