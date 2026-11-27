<script setup lang="ts">
import { computed } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { formatValue } from '../model/values'

const SHOWN_ENTRIES = 8
const flow = useFlowContext()
const entries = computed(() => flow.journal.value.slice(0, SHOWN_ENTRIES))
const timeText = (time: number) => new Date(time).toLocaleTimeString()
</script>

<template>
  <VCard variant="outlined" class="mt-4 pa-3">
    <h2 class="text-subtitle-2 mb-1">Журнал присвоєнь</h2>
    <p v-if="!entries.length" class="text-caption text-medium-emphasis">Поки порожньо. Запустіть будь-яку дію.</p>
    <ul class="log">
      <li v-for="entry in entries" :key="entry.id">
        <span><b>SET</b> {{ entry.target }} {{ formatValue(entry.before) }} → {{ formatValue(entry.after) }}</span>
        <span class="text-medium-emphasis">{{ entry.action }} · {{ timeText(entry.time) }}</span>
      </li>
    </ul>
  </VCard>
</template>

<style scoped>
.log {
  list-style: none;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
}
.log li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
}
</style>
