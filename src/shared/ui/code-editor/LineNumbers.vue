<script setup lang="ts">
/** The numbers beside a code editor; they share its line height and top padding. */
defineProps<{ count: number; activeLine: number }>()
defineEmits<{ pick: [line: number] }>()
</script>

<template>
  <ol class="numbers" aria-hidden="true">
    <li
      v-for="line in count"
      :key="line"
      class="numbers__line"
      :class="{ 'numbers__line--active': line === activeLine }"
      @click="$emit('pick', line)"
    >
      {{ line }}
    </li>
  </ol>
</template>

<style scoped>
.numbers {
  padding: var(--code-padding) 0;
  list-style: none;
  text-align: right;
  user-select: none;
  border-right: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}
.numbers__line {
  min-width: 36px;
  height: var(--code-line);
  padding: 0 8px;
  line-height: var(--code-line);
  color: rgba(var(--v-theme-on-surface), 0.4);
  cursor: pointer;
}
.numbers__line--active {
  background: rgba(var(--v-theme-on-surface), 0.09);
  color: rgb(var(--v-theme-on-surface));
}
</style>
