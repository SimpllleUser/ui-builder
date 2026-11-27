<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ signal: string | number }>()
// A new key draws the element anew, which starts the animation again even when it is still running.
const changes = ref(0)
watch(
  () => props.signal,
  () => changes.value++,
)
</script>

<template>
  <span :key="changes" :class="{ flash: changes > 0 }"><slot /></span>
</template>

<style scoped>
.flash {
  border-radius: 4px;
  animation: flash 0.9s ease-out;
}
@keyframes flash {
  from {
    background: rgba(var(--v-theme-warning), 0.55);
  }
  to {
    background: transparent;
  }
}
</style>
