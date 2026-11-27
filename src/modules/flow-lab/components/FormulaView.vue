<script setup lang="ts">
import { computed } from 'vue'
import { formulaSegments, SegmentKind, type ErrorRange } from '../formula'
import { useFlowContext } from '../model/flowContext'

const props = defineProps<{
  formula: string
  error?: ErrorRange
  /** Drawn under an input: nothing may change the width of the text. */
  isOverlay?: boolean
}>()
const flow = useFlowContext()
const segments = computed(() => formulaSegments(props.formula, flow.symbols.value, props.error))
</script>

<template>
  <span class="formula" :class="{ 'formula--overlay': isOverlay }"
    ><span
      v-for="(segment, index) in segments"
      :key="index"
      :class="[`formula__${segment.kind}`, { formula__error: segment.isError }]"
      ><VIcon
        v-if="!isOverlay && segment.kind === SegmentKind.Constant"
        icon="mdi-lock-outline"
        size="11"
        aria-label="константа"
      />{{ segment.text }}</span
    ></span
  >
</template>

<style scoped>
.formula {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: var(--flow-font-size, 12px);
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.formula--overlay {
  white-space: pre;
}
.formula__data,
.formula__constant {
  white-space: nowrap;
  border-radius: 4px;
  padding: 1px 0;
}
.formula__data {
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
}
.formula__constant {
  box-shadow: 0 0 0 1px rgba(var(--v-theme-on-surface), 0.45);
}
.formula__function {
  font-weight: 700;
}
.formula__error {
  text-decoration: underline wavy rgb(var(--v-theme-error));
  text-underline-offset: 3px;
}
</style>
