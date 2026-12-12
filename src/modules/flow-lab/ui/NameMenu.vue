<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{ initial?: string; label: string }>()
const emit = defineEmits<{ save: [name: string] }>()

const isOpen = ref(false)
const name = ref('')
watch(isOpen, open => {
  if (open) name.value = props.initial ?? ''
})
const save = () => {
  if (!name.value.trim()) return
  emit('save', name.value)
  isOpen.value = false
}
</script>

<template>
  <VMenu v-model="isOpen" :close-on-content-click="false" location="bottom start">
    <template #activator="{ props: menu }">
      <slot :menu="menu" />
    </template>
    <VCard width="260">
      <VCardText class="pa-3">
        <VTextField
          v-model="name"
          :label="label"
          density="compact"
          variant="outlined"
          autofocus
          hide-details
          @keydown.enter="save"
        />
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn size="small" variant="text" @click="isOpen = false">Скасувати</VBtn>
        <VBtn size="small" variant="flat" color="primary" :disabled="!name.trim()" @click="save">Зберегти</VBtn>
      </VCardActions>
    </VCard>
  </VMenu>
</template>
