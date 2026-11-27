<script setup lang="ts">
import { computed, ref } from 'vue'
import { EXAMPLES } from '../content/examples'
import ExampleSandbox from './ExampleSandbox.vue'

const selectedId = ref(EXAMPLES[0].id)
const selected = computed(() => EXAMPLES.find(example => example.id === selectedId.value) ?? EXAMPLES[0])
/** Counts restarts; a new key builds the sandbox from its schema again. */
const restarts = ref(0)
</script>

<template>
  <VChipGroup v-model="selectedId" mandatory column selected-class="text-primary" aria-label="Приклади">
    <VChip v-for="example in EXAMPLES" :key="example.id" :value="example.id">{{ example.title }}</VChip>
  </VChipGroup>
  <ExampleSandbox :key="`${selected.id}-${restarts}`" :example="selected" @restart="restarts++" />
</template>
