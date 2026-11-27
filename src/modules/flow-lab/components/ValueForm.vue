<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { PatchKind, type FlowPatch } from '../model/patches'
import { EntityKind, SourceKind, type ValueEntity } from '../model/schema'
import ValueTree from './ValueTree.vue'

/** Edits the entity it is given; without one it creates a new entity of that kind. */
const props = defineProps<{ kind: ValueEntity['kind']; entity?: ValueEntity }>()
const emit = defineEmits<{ close: [] }>()
const flow = useFlowContext()

const isSource = props.kind === EntityKind.Source
const name = ref(props.entity?.name ?? '')
const sourceKind = ref(props.entity?.kind === EntityKind.Source ? props.entity.source : SourceKind.Ref)
const text = ref(JSON.stringify(props.entity?.value ?? 0, null, 2))
const label = isSource ? 'Default (JSON)' : 'Значення (JSON)'

const edited = (value: unknown): ValueEntity =>
  props.kind === EntityKind.Source
    ? { kind: EntityKind.Source, name: name.value, source: sourceKind.value, value }
    : { kind: EntityKind.Constant, name: name.value, value }
const patch = computed<FlowPatch | null>(() => {
  try {
    const entity = edited(JSON.parse(text.value))
    return props.entity
      ? { kind: PatchKind.UpdateValue, name: props.entity.name, entity }
      : { kind: PatchKind.AddValue, entity }
  } catch {
    return null
  }
})
const error = computed(() => {
  if (!patch.value) return 'Це не JSON. Текст пишеться в лапках: "abc".'
  const issues = flow.check(patch.value)
  // The problem with the name itself says more than what it breaks elsewhere.
  return (issues.find(issue => issue.entity === name.value) ?? issues[0])?.message
})
const save = () => {
  if (patch.value && !flow.apply(patch.value).length) emit('close')
}
</script>

<template>
  <VCard width="320">
    <VCardText class="pa-3">
      <div v-if="entity" class="mb-2">
        <div class="text-caption text-medium-emphasis">Зараз</div>
        <ValueTree :value="flow.valueOf(entity)" />
      </div>
      <VTextField v-model="name" label="Назва" density="compact" variant="outlined" :autofocus="!entity" hide-details />
      <VBtnToggle
        v-if="isSource"
        v-model="sourceKind"
        class="mt-2"
        density="compact"
        variant="outlined"
        mandatory
        divided
      >
        <VBtn v-for="item in Object.values(SourceKind)" :key="item" size="small" :value="item">{{ item }}</VBtn>
      </VBtnToggle>
      <VTextarea
        v-model="text"
        class="value-text mt-2"
        :label="label"
        density="compact"
        variant="outlined"
        rows="1"
        max-rows="10"
        auto-grow
        spellcheck="false"
        :error="!!error"
        hide-details
      />
      <p v-if="error" class="text-error text-caption mt-1" role="alert">{{ error }}</p>
    </VCardText>
    <VCardActions>
      <VSpacer />
      <VBtn size="small" variant="text" @click="emit('close')">Скасувати</VBtn>
      <VBtn size="small" variant="flat" color="primary" :disabled="!!error" @click="save">Зберегти</VBtn>
    </VCardActions>
  </VCard>
</template>

<style scoped>
.value-text :deep(textarea) {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
}
</style>
