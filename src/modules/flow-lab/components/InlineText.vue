<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ text: string }>()
// Every second part was between backticks.
const parts = computed(() => props.text.split('`'))
</script>

<template>
  <span
    ><template v-for="(part, index) in parts" :key="index"
      ><code v-if="index % 2" class="inline-code">{{ part }}</code
      ><template v-else>{{ part }}</template></template
    ></span
  >
</template>

<style scoped>
.inline-code {
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 0.9em;
}
</style>
