<script setup lang="ts">
import { EntityKind } from '../model/schema'
import ComputationChips from './ComputationChips.vue'
import HistoryButtons from './HistoryButtons.vue'
import ValueBar from './ValueBar.vue'

defineProps<{ title: string; value: string }>()
const isOpen = defineModel<boolean>({ required: true })
const VALUE_KINDS = [EntityKind.Constant, EntityKind.Source] as const
</script>

<template>
  <VDialog v-model="isOpen" max-width="1100" scrollable>
    <VCard>
      <div class="dialog__header">
        <h2 class="dialog__title">{{ title }}</h2>
        <span class="dialog__value">{{ value }}</span>
        <VSpacer />
        <slot name="actions" />
        <HistoryButtons />
        <VBtn size="small" variant="text" icon="mdi-close" aria-label="Закрити" @click="isOpen = false" />
      </div>
      <VDivider />
      <VCardText class="dialog__content">
        <div class="dialog__main"><slot /></div>
        <aside class="dialog__values" aria-label="Константи, дані та обчислення">
          <ValueBar v-for="kind in VALUE_KINDS" :key="kind" :kind="kind" />
          <ComputationChips />
        </aside>
      </VCardText>
    </VCard>
  </VDialog>
</template>

<style scoped>
.dialog__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
}
.dialog__title,
.dialog__value {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 15px;
}
.dialog__content {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  min-height: 320px;
}
/* Everything written in the formula font grows with this. */
.dialog__main {
  flex: 3 1 420px;
  min-width: 0;
  --flow-font-size: 16px;
}
.dialog__values {
  flex: 1 1 240px;
  align-content: start;
}
/* The side list is narrow: each title gets its own line. */
.dialog__values :deep(.value-bar__title) {
  width: 100%;
}
</style>
