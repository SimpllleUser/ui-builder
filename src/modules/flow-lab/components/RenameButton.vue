<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { PatchKind, type FlowPatch } from '../model/patches'

const props = defineProps<{ name: string }>()
const flow = useFlowContext()

const isOpen = ref(false)
const next = ref(props.name)
watch(isOpen, open => {
  if (open) next.value = props.name
})
const patch = computed<FlowPatch>(() => ({ kind: PatchKind.Rename, name: props.name, to: next.value }))
const error = computed(() => {
  if (!isOpen.value || next.value === props.name) return ''
  const issues = flow.check(patch.value)
  // The problem with the name itself says more than what it breaks elsewhere.
  return (issues.find(issue => issue.entity === next.value) ?? issues[0])?.message ?? ''
})
const save = () => {
  if (!error.value && !flow.apply(patch.value).length) isOpen.value = false
}
</script>

<template>
  <VMenu v-model="isOpen" :close-on-content-click="false" location="bottom end">
    <template #activator="{ props: menu }">
      <VBtn
        v-bind="menu"
        size="x-small"
        density="comfortable"
        variant="text"
        icon="mdi-form-textbox"
        :aria-label="`Перейменувати ${name}`"
        title="Перейменувати"
      />
    </template>
    <VCard width="280">
      <VCardText class="pa-3">
        <VTextField
          v-model="next"
          label="Назва"
          density="compact"
          variant="outlined"
          autofocus
          hide-details
          :error="!!error"
          @keydown.enter="save"
        />
        <p v-if="error" class="text-error text-caption mt-1" role="alert">{{ error }}</p>
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn size="small" variant="text" @click="isOpen = false">Скасувати</VBtn>
        <VBtn size="small" variant="flat" color="primary" :disabled="!!error" @click="save">Зберегти</VBtn>
      </VCardActions>
    </VCard>
  </VMenu>
</template>
