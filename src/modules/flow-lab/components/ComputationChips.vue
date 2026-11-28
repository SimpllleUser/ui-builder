<script setup lang="ts">
import { computed } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { entitiesOf, EntityKind, type ComputationEntity } from '../model/schema'
import { formatValue } from '../model/values'
import FlashValue from './FlashValue.vue'
import { KIND_VIEWS } from './kinds'

/** Computations with their values, to look at only: a formula is edited in its own block. */
const flow = useFlowContext()
const view = KIND_VIEWS[EntityKind.Computation]
const computations = computed(() =>
  entitiesOf(flow.schema.value, EntityKind.Computation).map((entity: ComputationEntity) => ({
    ...entity,
    value: flow.errorOf(entity) ? 'помилка' : formatValue(flow.valueOf(entity)),
    error: flow.errorOf(entity),
  })),
)
</script>

<template>
  <section class="computation-chips" :aria-label="view.title">
    <h2 class="computation-chips__title text-subtitle-2">{{ view.title }}</h2>
    <VChip
      v-for="item in computations"
      :key="item.name"
      class="computation-chips__chip"
      size="small"
      variant="tonal"
      :color="item.error ? 'error' : view.color"
      :prepend-icon="view.icon"
      :title="item.error ?? item.formula"
    >
      <b class="mr-1">{{ item.name }}</b>
      <FlashValue :signal="flow.changes.value[item.name] ?? 0">{{ item.value }}</FlashValue>
    </VChip>
  </section>
</template>

<style scoped>
.computation-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.computation-chips__title {
  width: 100%;
}
.computation-chips__chip {
  font-family: 'JetBrains Mono Variable', monospace;
}
</style>
