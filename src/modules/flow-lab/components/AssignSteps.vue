<script setup lang="ts">
import { computed } from 'vue'
import { TriggerKind, type ActionEntity } from '../model/schema'
import FormulaView from './FormulaView.vue'

const props = defineProps<{ action: ActionEntity }>()

/** Empty for a manual action: that is the usual case and needs no line of its own. */
const triggerText = computed(() => {
  const { trigger } = props.action
  if (trigger.kind === TriggerKind.Manual) return ''
  const delay = trigger.debounceMs ? ` · debounce ${trigger.debounceMs} мс` : ''
  return `ON CHANGE ${trigger.path}${delay}`
})
/** The formula without its leading `=`, which the arrow replaces. */
const body = (expression: string) => expression.replace(/^\s*=\s*/, '')
</script>

<template>
  <div>
    <div v-if="triggerText" class="text-caption text-medium-emphasis">{{ triggerText }}</div>
    <p v-if="!action.steps.length" class="text-caption">Кроків ще немає. Додайте їх через олівець.</p>
    <ol class="steps">
      <li v-for="(step, index) in action.steps" :key="index">
        <span class="steps__keyword">SET</span> {{ step.target }} ← <FormulaView :formula="body(step.expression)" />
      </li>
    </ol>
  </div>
</template>

<style scoped>
.steps {
  list-style: none;
  margin: 0;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: var(--flow-font-size, 12px);
}
.steps__keyword {
  font-weight: 700;
}
</style>
