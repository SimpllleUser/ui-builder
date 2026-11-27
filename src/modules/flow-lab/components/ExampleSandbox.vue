<script setup lang="ts">
import { provide } from 'vue'
import type { Example } from '../content/examples'
import { FLOW_KEY } from '../model/flowContext'
import { useFlow } from '../model/useFlow'
import AssignLog from './AssignLog.vue'
import FlowBoard from './FlowBoard.vue'
import InlineText from './InlineText.vue'

const props = defineProps<{ example: Example }>()
const emit = defineEmits<{ restart: [] }>()
// An engine of its own and nothing saved: playing here never touches the board.
provide(FLOW_KEY, useFlow(props.example.schema()))
const schemaText = JSON.stringify(props.example.schema(), null, 2)
</script>

<template>
  <section :aria-label="example.title">
    <p class="mb-2">{{ example.summary }}</p>
    <VAlert variant="tonal" type="info" title="Спробуйте" class="mb-3">
      <ul class="sandbox__steps">
        <li v-for="step in example.tryIt" :key="step"><InlineText :text="step" /></li>
      </ul>
    </VAlert>
    <div class="d-flex justify-end mb-2">
      <VBtn size="small" variant="text" prepend-icon="mdi-restore" @click="emit('restart')">Скинути приклад</VBtn>
    </div>
    <FlowBoard />
    <AssignLog />
    <details class="mt-3">
      <summary class="text-body-2">JSON цього прикладу</summary>
      <pre class="sandbox__schema">{{ schemaText }}</pre>
    </details>
  </section>
</template>

<style scoped>
.sandbox__steps {
  padding-left: 18px;
}
.sandbox__schema {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
  overflow-x: auto;
}
</style>
