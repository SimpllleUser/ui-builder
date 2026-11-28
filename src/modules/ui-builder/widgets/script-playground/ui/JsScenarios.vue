<script setup lang="ts">
import type { Mocks } from '../../../../../shared/lib/js-sandbox'
import type { Scenario } from '../model/snippets'
import NameMenu from './NameMenu.vue'

const props = defineProps<{ scenarios: Scenario[]; mocks: Mocks; hasMocks: boolean }>()
defineEmits<{ apply: [mocks: Mocks]; save: [name: string]; remove: [name: string] }>()

const isApplied = ({ mocks }: Scenario) => {
  const names = Object.keys(mocks)
  return names.length === Object.keys(props.mocks).length && names.every(name => mocks[name] === props.mocks[name])
}
const summary = ({ mocks }: Scenario) =>
  Object.entries(mocks)
    .map(([name, value]) => `${name} = ${value}`)
    .join(', ')
</script>

<template>
  <div v-if="hasMocks || scenarios.length" class="scenarios" aria-label="Сценарії підмін">
    <span class="text-caption">Сценарії:</span>
    <VChip
      v-for="scenario in scenarios"
      :key="scenario.name"
      size="small"
      closable
      :close-label="`Видалити сценарій ${scenario.name}`"
      :variant="isApplied(scenario) ? 'flat' : 'outlined'"
      :color="isApplied(scenario) ? 'warning' : undefined"
      :title="summary(scenario)"
      @click="$emit('apply', scenario.mocks)"
      @click:close="$emit('remove', scenario.name)"
    >
      {{ scenario.name }}
    </VChip>
    <NameMenu v-if="hasMocks" label="Назва сценарію" @save="$emit('save', $event)">
      <template #default="{ menu }">
        <VBtn v-bind="menu" size="small" variant="text" prepend-icon="mdi-content-save-outline">Зберегти сценарій</VBtn>
      </template>
    </NameMenu>
  </div>
</template>

<style scoped>
.scenarios {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
</style>
