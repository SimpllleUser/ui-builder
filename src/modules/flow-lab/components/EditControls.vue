<script setup lang="ts">
defineProps<{ isEditing: boolean; canSave: boolean }>()
defineEmits<{ start: []; save: []; cancel: [] }>()
</script>

<template>
  <VBtn
    v-if="!isEditing"
    size="x-small"
    density="comfortable"
    variant="text"
    icon="mdi-pencil-outline"
    aria-label="Редагувати"
    title="Редагувати"
    @click="$emit('start')"
  />
  <template v-else>
    <VBtn
      size="x-small"
      density="comfortable"
      variant="text"
      color="primary"
      icon="mdi-check"
      aria-label="Готово"
      title="Готово"
      :disabled="!canSave"
      @click="$emit('save')"
    />
    <VBtn
      size="x-small"
      density="comfortable"
      variant="text"
      icon="mdi-close"
      aria-label="Скасувати редагування"
      title="Скасувати"
      @click="$emit('cancel')"
    />
  </template>
</template>
