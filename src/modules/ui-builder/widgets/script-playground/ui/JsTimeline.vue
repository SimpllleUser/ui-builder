<script setup lang="ts">
import type { TimelineStep } from '../../../../../shared/lib/js-sandbox'

const props = defineProps<{ steps: TimelineStep[]; code: string }>()
defineEmits<{ line: [line: number] }>()

const sourceOf = (line: number) => props.code.split('\n')[line - 1]?.trim() ?? ''
</script>

<template>
  <section v-if="steps.length" aria-label="Хронологія змін">
    <h2 class="timeline__title">Хронологія змін</h2>
    <ol class="timeline">
      <li v-for="(step, index) in steps" :key="index" class="timeline__step">
        <button type="button" class="timeline__line" @click="$emit('line', step.line)">рядок {{ step.line }}</button>
        <code class="timeline__source">{{ sourceOf(step.line) }}</code>
        <ul class="timeline__changes">
          <li v-for="change in step.changes" :key="change.path">
            <b :class="{ timeline__computed: change.isComputed }">{{ change.path }}</b>
            {{ change.from }} → {{ change.to }}
            <span v-if="change.because.length" class="timeline__because">
              бо змінилось {{ change.because.join(', ') }}
            </span>
          </li>
        </ul>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.timeline__title {
  margin: 12px 0 4px;
  font-size: 13px;
}
.timeline {
  margin-bottom: 8px;
  list-style: none;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.timeline__step {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  padding: 3px 0;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
}
.timeline__line {
  text-align: left;
  color: rgb(var(--v-theme-primary));
}
.timeline__source {
  opacity: 0.55;
}
.timeline__changes {
  grid-column: 2;
  list-style: none;
}
.timeline__computed {
  color: rgb(var(--v-theme-success));
}
.timeline__because {
  margin-left: 8px;
  opacity: 0.55;
}
</style>
