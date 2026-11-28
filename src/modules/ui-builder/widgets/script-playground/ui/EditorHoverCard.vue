<script setup lang="ts">
import type { Hover } from '../model/useHover'

/** What the mouse rests on: its type, and what is wrong there. */
defineProps<{ hover: Hover; scrollLeft: number }>()
</script>

<template>
  <div
    class="hover"
    role="tooltip"
    :style="{
      top: `calc(var(--code-padding) + ${hover.row + 1} * var(--code-line))`,
      left: `max(0px, min(calc(12px + ${hover.column}ch - ${scrollLeft}px), 100% - 420px))`,
    }"
  >
    <div v-if="hover.runError" class="text-error">{{ hover.runError }}</div>
    <div v-for="message in hover.typeErrors" :key="message" class="text-warning">{{ message }}</div>
    <div v-if="hover.type">{{ hover.type }}</div>
    <div v-if="hover.documentation" class="hover__docs">{{ hover.documentation }}</div>
  </div>
</template>

<style scoped>
/* Only to be read: the mouse goes through it to the code. */
.hover {
  position: absolute;
  z-index: 2;
  width: max-content;
  max-width: min(420px, 100%);
  max-height: 200px;
  overflow: hidden;
  padding: 4px 8px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.25);
  border-radius: 6px;
  background: rgb(var(--v-theme-surface));
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  pointer-events: none;
}
.hover__docs {
  opacity: 0.7;
}
</style>
