<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { demoSchema } from '../model/demoSchema'
import { useFlowContext } from '../model/flowContext'
import { PatchKind, type FlowPatch } from '../model/patches'
import type { SchemaIssue } from '../model/validate'

const isOpen = defineModel<boolean>({ required: true })
const flow = useFlowContext()

const toText = (schema: unknown) => JSON.stringify(schema, null, 2)
const text = ref('')
watch(isOpen, open => {
  if (open) text.value = toText(flow.schema.value)
})

const patch = computed<FlowPatch | null>(() => {
  try {
    return { kind: PatchKind.ReplaceSchema, schema: JSON.parse(text.value) }
  } catch {
    return null
  }
})
const issues = computed<SchemaIssue[]>(() => {
  if (!isOpen.value) return []
  return patch.value ? flow.check(patch.value) : [{ entity: '', message: 'Це не JSON.' }]
})
const place = ({ entity, step }: SchemaIssue) =>
  [entity, step === undefined ? '' : `крок ${step + 1}`].filter(Boolean).join(', ')

const save = () => {
  if (patch.value && !flow.apply(patch.value).length) isOpen.value = false
}
</script>

<template>
  <VDialog v-model="isOpen" max-width="720" scrollable>
    <VCard title="Схема">
      <VCardText>
        <VTextarea v-model="text" class="schema-text" rows="18" aria-label="Схема у JSON" spellcheck="false" />
        <ul class="text-error text-caption" role="alert">
          <li v-for="(issue, index) in issues" :key="index">
            <b v-if="place(issue)">{{ place(issue) }}: </b>{{ issue.message }}
          </li>
        </ul>
      </VCardText>
      <VCardActions>
        <VBtn variant="text" @click="text = toText(demoSchema())">Вставити демо</VBtn>
        <VSpacer />
        <VBtn variant="text" @click="isOpen = false">Скасувати</VBtn>
        <VBtn color="primary" variant="flat" :disabled="issues.length > 0" @click="save">Зберегти</VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<style scoped>
.schema-text :deep(textarea) {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
}
</style>
