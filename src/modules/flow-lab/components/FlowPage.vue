<script setup lang="ts">
import { provide, ref, watch } from 'vue'
import { FLOW_KEY } from '../model/flowContext'
import { loadSchema, saveSchema } from '../model/schemaStorage'
import { useFlow } from '../model/useFlow'
import AssignLog from './AssignLog.vue'
import ExamplesView from './ExamplesView.vue'
import FlowBoard from './FlowBoard.vue'
import HistoryButtons from './HistoryButtons.vue'
import JsView from './JsView.vue'
import { PageTab } from './pageTab'
import SchemaDialog from './SchemaDialog.vue'
import TutorialView from './TutorialView.vue'
import { useHistoryShortcuts } from './useHistoryShortcuts'
import './field.css'

const flow = useFlow(loadSchema(), { onSave: saveSchema })
provide(FLOW_KEY, flow)
const isSchemaOpen = ref(false)
const tab = ref(PageTab.Board)
const hasOpenedCode = ref(false)
watch(tab, next => (hasOpenedCode.value ||= next === PageTab.Code))
useHistoryShortcuts(flow, () => tab.value === PageTab.Board)
</script>

<template>
  <VApp>
    <VMain class="page-scroll">
      <VContainer fluid>
        <header class="page-header">
          <h1 class="text-h6">Flow lab</h1>
          <ul class="legend" aria-label="Позначення">
            <li><b>=</b> обчислюється</li>
            <li><b>←</b> присвоюється</li>
            <li><VIcon icon="mdi-lock-outline" size="14" aria-hidden="true" /> константа</li>
          </ul>
          <VSpacer />
          <template v-if="tab === PageTab.Board">
            <HistoryButtons />
            <VBtn size="small" variant="text" prepend-icon="mdi-restore" @click="flow.reset">Скинути дані</VBtn>
            <VBtn size="small" variant="tonal" prepend-icon="mdi-code-json" @click="isSchemaOpen = true">Схема</VBtn>
          </template>
        </header>
        <VTabs v-model="tab" density="compact" class="mb-3">
          <VTab :value="PageTab.Board">Дошка</VTab>
          <VTab :value="PageTab.Code">Код</VTab>
          <VTab :value="PageTab.Tutorial">Tutorial</VTab>
          <VTab :value="PageTab.Examples">Examples</VTab>
        </VTabs>
        <!-- Only hidden, so collapsed blocks and drafts are still there on the way back. -->
        <div v-show="tab === PageTab.Board">
          <FlowBoard />
          <AssignLog />
        </div>
        <div v-if="hasOpenedCode" v-show="tab === PageTab.Code">
          <JsView :is-active="tab === PageTab.Code" />
        </div>
        <TutorialView v-if="tab === PageTab.Tutorial" />
        <ExamplesView v-if="tab === PageTab.Examples" />
      </VContainer>
    </VMain>
    <SchemaDialog v-model="isSchemaOpen" />
  </VApp>
</template>

<style scoped>
/* The editor's global styles, loaded for this page too, stop the document from scrolling. */
.page-scroll {
  /* Vuetify lets main grow with its content; it has to shrink to the window to have something to scroll. */
  flex: 1 1 0;
  min-height: 0;
  overflow: auto;
}
.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
}
.legend {
  display: flex;
  gap: 12px;
  list-style: none;
  font-size: 12px;
}
</style>
