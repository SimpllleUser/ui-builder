<script setup lang="ts">
import { useFlowContext } from '../model/flowContext'

const flow = useFlowContext()
</script>

<template>
  <span class="d-inline-flex">
    <VBtn
      size="small"
      variant="text"
      icon="mdi-undo"
      aria-label="Скасувати зміну схеми"
      title="Скасувати зміну схеми"
      :disabled="!flow.canUndo.value"
      @click="flow.undo"
    />
    <VBtn
      size="small"
      variant="text"
      icon="mdi-redo"
      aria-label="Повернути зміну схеми"
      title="Повернути зміну схеми"
      :disabled="!flow.canRedo.value"
      @click="flow.redo"
    />
  </span>
</template>
