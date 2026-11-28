<script setup lang="ts">
import { computed, useId } from 'vue'
import { inputValue } from '../../../shared/lib/dom'
import { useFlowContext } from '../model/flowContext'
import { TriggerKind } from '../model/schema'
import { IssueField, type SchemaIssue } from '../model/validate'
import type { TriggerDraft } from './useActionDraft'

const props = defineProps<{ action: string; issues: SchemaIssue[] }>()
const emit = defineEmits<{ commit: [] }>()
const trigger = defineModel<TriggerDraft>({ required: true })
const flow = useFlowContext()

const LABELS: Record<TriggerKind, string> = { [TriggerKind.Manual]: 'Вручну', [TriggerKind.Change]: 'ON CHANGE' }

const pathsId = useId()
const paths = computed(() => flow.symbols.value.map(symbol => symbol.name))
const issueOf = (field: IssueField) =>
  props.issues.find(issue => issue.entity === props.action && issue.field === field)

const change = (part: Partial<TriggerDraft>) => {
  trigger.value = { ...trigger.value, ...part }
}
</script>

<template>
  <div class="trigger">
    <VBtnToggle
      :model-value="trigger.kind"
      density="compact"
      variant="outlined"
      mandatory
      divided
      aria-label="Тип запуску"
      @update:model-value="change({ kind: $event })"
    >
      <VBtn v-for="kind in Object.values(TriggerKind)" :key="kind" size="small" :value="kind">{{ LABELS[kind] }}</VBtn>
    </VBtnToggle>
    <template v-if="trigger.kind === TriggerKind.Change">
      <datalist :id="pathsId">
        <option v-for="path in paths" :key="path" :value="path" />
      </datalist>
      <div class="trigger__fields">
        <label class="trigger__field trigger__field--path">
          <span class="text-caption">Шлях</span>
          <input
            class="flow-field"
            :value="trigger.path"
            :list="pathsId"
            :aria-invalid="!!issueOf(IssueField.TriggerPath)"
            autocomplete="off"
            spellcheck="false"
            @input="change({ path: inputValue($event) })"
            @keydown.enter="emit('commit')"
          />
          <span v-if="issueOf(IssueField.TriggerPath)" class="text-error text-caption" role="alert">
            {{ issueOf(IssueField.TriggerPath)?.message }}
          </span>
        </label>
        <label class="trigger__field">
          <span class="text-caption">debounce, мс</span>
          <input
            class="flow-field"
            :value="trigger.debounce"
            :aria-invalid="!!issueOf(IssueField.Debounce)"
            inputmode="numeric"
            autocomplete="off"
            placeholder="0"
            @input="change({ debounce: inputValue($event) })"
            @keydown.enter="emit('commit')"
          />
          <span v-if="issueOf(IssueField.Debounce)" class="text-error text-caption" role="alert">
            {{ issueOf(IssueField.Debounce)?.message }}
          </span>
        </label>
      </div>
    </template>
  </div>
</template>

<style scoped>
.trigger {
  margin-bottom: 12px;
}
.trigger__fields {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
  margin-top: 6px;
}
.trigger__field {
  display: flex;
  flex: 1 1 100px;
  flex-direction: column;
  min-width: 0;
}
.trigger__field--path {
  flex: 3 1 180px;
}
.trigger__field input {
  height: 32px;
  padding: 0 8px;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: var(--flow-font-size, 12px);
}
</style>
