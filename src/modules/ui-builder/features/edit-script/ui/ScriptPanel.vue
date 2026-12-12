<script setup lang="ts">
import { computed, onScopeDispose, ref, toRef, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import {
  editorScope,
  GLOBAL_SCRIPT,
  namesAround,
  ScriptLevel,
  useUiTreeStore,
  variableNames,
  type ScriptTarget,
} from '../../../entities/ui-node'
import { createTypeClient } from '../../../../../shared/lib/js-language'
import { useScriptDraft } from '../model/useScriptDraft'
import { usePointedVariable } from '../model/usePointedVariable'
import { useScriptPanel } from '../model/useScriptPanel'
import ScriptEditor from './ScriptEditor.vue'

const MIN_HEIGHT = 160
const DEFAULT_HEIGHT = 300
const KEY_STEP = 40
const HINT_DELAY_MS = 700
/** What the rest of the window keeps. */
const ROOM_LEFT = 220

/** Which project is open: its unapplied code is kept apart from that of others. */
const props = defineProps<{ projectId: string }>()
const store = useUiTreeStore()
const { panel, open, close } = useScriptPanel()

const types = createTypeClient()
onScopeDispose(types.dispose)

const page = computed(() => store.project.pages.find(item => item.id === store.activePageId) ?? store.project.pages[0])
/** The selected element, unless it is the page itself, whose code is the page's. */
const element = computed(() => {
  const id = store.selectedNodeId
  return id && id !== page.value.root.id ? store.findNodeById(id) : null
})
const target = computed<ScriptTarget>(() => ({
  level: panel.level,
  pageId: page.value.id,
  nodeId: element.value?.id,
}))
// Choosing an element shows its own code; the other levels stay one click away.
watch(
  () => element.value?.id,
  id => id && open(ScriptLevel.Element),
)
const isMissingElement = computed(() => panel.level === ScriptLevel.Element && !element.value)

const { text, isDirty, isOutdated, problem, apply, discard } = useScriptDraft(target, toRef(props, 'projectId'))
const scope = computed(() => editorScope(store.project, target.value))
const editorKey = computed(() => [panel.level, page.value.id, target.value.nodeId, scope.value.before].join('|'))
/** Names from outside this script. */
const outside = computed(() => {
  if (panel.level === ScriptLevel.Global) return []
  if (panel.level === ScriptLevel.Page) return variableNames(store.project)
  return element.value ? namesAround(store.project, element.value.id) : []
})

const levels = computed(() => [
  { value: ScriptLevel.Global, title: 'Global' },
  { value: ScriptLevel.Page, title: `Page: ${page.value.name}` },
  { value: ScriptLevel.Element, title: element.value ? `Element: ${element.value.name}` : 'Element' },
])

// A line being typed is often unfinished; the reason is shown once typing pauses. Apply is held back at once.
const settledText = refDebounced(text, HINT_DELAY_MS)
const shownProblem = computed(() => (settledText.value === text.value ? problem.value : null))

/** What failed in this script in the running Preview, by line. Lines of unapplied text would not match. */
const runErrors = computed(() => {
  const { level, pageId, nodeId } = target.value
  const key = level === ScriptLevel.Global ? GLOBAL_SCRIPT : level === ScriptLevel.Page ? pageId : nodeId
  const problems = isDirty.value ? [] : store.scriptProblems
  return new Map(problems.flatMap(item => (item.script === key && item.line ? [[item.line, item.message]] : [])))
})

const pointAt = usePointedVariable(target, text)

const height = ref(DEFAULT_HEIGHT)
const resize = (next: number) => (height.value = Math.min(Math.max(next, MIN_HEIGHT), window.innerHeight - ROOM_LEFT))
const startResize = (event: PointerEvent) => {
  const handle = event.currentTarget
  if (!(handle instanceof HTMLElement)) return
  const from = { y: event.clientY, height: height.value }
  const drag = (move: PointerEvent) => resize(from.height + from.y - move.clientY)
  handle.setPointerCapture(event.pointerId)
  handle.addEventListener('pointermove', drag)
  handle.addEventListener('lostpointercapture', () => handle.removeEventListener('pointermove', drag), { once: true })
}
</script>

<template>
  <!-- Escape must not reach the builder, where it would clear the selection this panel follows. -->
  <section class="script-panel" aria-label="Code" :style="{ height: `${height}px` }" @keydown.esc.stop>
    <div
      class="script-panel__resizer"
      role="separator"
      aria-label="Resize code panel"
      aria-orientation="horizontal"
      tabindex="0"
      @pointerdown="startResize"
      @keydown.up.prevent="resize(height + KEY_STEP)"
      @keydown.down.prevent="resize(height - KEY_STEP)"
    />
    <header class="script-panel__header">
      <VBtnToggle :model-value="panel.level" density="compact" mandatory @update:model-value="open">
        <VBtn v-for="level in levels" :key="level.value" size="small" :value="level.value">{{ level.title }}</VBtn>
      </VBtnToggle>
      <VSpacer />
      <span v-if="isDirty" class="text-caption text-warning">Not applied</span>
      <VBtn size="small" variant="text" :disabled="!isDirty" @click="discard">Revert</VBtn>
      <VBtn
        size="small"
        color="primary"
        variant="flat"
        title="Ctrl/⌘ + Enter"
        :disabled="!isDirty || !!problem || isMissingElement"
        @click="apply"
      >
        Apply
      </VBtn>
      <VBtn size="small" variant="text" icon="mdi-close" aria-label="Close code panel" @click="close" />
    </header>

    <p v-if="isMissingElement" class="script-panel__note">Select an element to write code of its own.</p>
    <template v-else>
      <p v-if="shownProblem" class="script-panel__note text-error" role="alert">{{ shownProblem }}</p>
      <p v-if="isOutdated" class="script-panel__note text-warning" role="alert">
        The saved code changed. Apply replaces it with this text; Revert shows what is saved.
      </p>
      <p v-if="outside.length" class="script-panel__note text-medium-emphasis">Also here: {{ outside.join(', ') }}</p>
      <div class="script-panel__body">
        <ScriptEditor
          :key="editorKey"
          v-model="text"
          :types="types"
          :scope="scope"
          :errors="runErrors"
          :line="panel.line"
          :jump="panel.jump"
          @apply="apply"
          @point="pointAt"
        />
      </div>
    </template>
  </section>
</template>

<style scoped>
.script-panel {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-height: 0;
  background: rgb(var(--v-theme-surface));
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.script-panel__resizer {
  height: 6px;
  cursor: row-resize;
  touch-action: none;
}
.script-panel__resizer:hover,
.script-panel__resizer:focus-visible {
  background: rgba(var(--v-theme-primary), 0.5);
}
.script-panel__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 0 12px 6px;
}
.script-panel__note {
  padding: 0 12px 4px;
  font-size: 12px;
}
.script-panel__body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
</style>
