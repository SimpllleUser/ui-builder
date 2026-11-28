<script setup lang="ts">
import { computed, useId } from 'vue'
import { inputValue } from '../../../shared/lib/dom'
import { useFlowContext } from '../model/flowContext'
import { entitiesOf, EntityKind } from '../model/schema'
import { IssueField, type SchemaIssue } from '../model/validate'
import FormulaEditor from './FormulaEditor.vue'
import { stepDraft, type StepDraft } from './useActionDraft'

const props = defineProps<{ action: string; issues: SchemaIssue[] }>()
const emit = defineEmits<{ commit: [] }>()
const steps = defineModel<StepDraft[]>({ required: true })
const flow = useFlowContext()

const targetsId = useId()
const targets = computed(() => entitiesOf(flow.schema.value, EntityKind.Source).map(source => source.name))

const issueOf = (index: number, field: IssueField) =>
  props.issues.find(issue => issue.entity === props.action && issue.step === index && issue.field === field)
/** Problems that belong to no field, such as a cycle between reactions. */
const otherIssues = computed(() => props.issues.filter(issue => issue.field === undefined))

const change = (index: number, part: Partial<StepDraft>) => {
  steps.value = steps.value.map((step, position) => (position === index ? { ...step, ...part } : step))
}
const add = () => {
  steps.value = [...steps.value, stepDraft({ target: '', expression: '= ' })]
}
const remove = (index: number) => {
  steps.value = steps.value.filter((_, position) => position !== index)
}
const moveUp = (index: number) => {
  const next = [...steps.value]
  next.splice(index - 1, 0, ...next.splice(index, 1))
  steps.value = next
}
</script>

<template>
  <div>
    <datalist :id="targetsId">
      <option v-for="name in targets" :key="name" :value="name" />
    </datalist>
    <ol class="steps-editor">
      <li v-for="(step, index) in steps" :key="step.id" class="steps-editor__step">
        <div class="steps-editor__row">
          <b>SET</b>
          <input
            class="steps-editor__target flow-field"
            :class="{ 'flow-field--invalid': issueOf(index, IssueField.Target) }"
            :value="step.target"
            :list="targetsId"
            :aria-label="`Крок ${index + 1}: ціль`"
            :aria-invalid="!!issueOf(index, IssueField.Target)"
            placeholder="ціль"
            autocomplete="off"
            spellcheck="false"
            @input="change(index, { target: inputValue($event) })"
            @keydown.enter="emit('commit')"
          />
          <b>←</b>
          <VSpacer />
          <VBtn
            size="x-small"
            variant="text"
            icon="mdi-arrow-up"
            :aria-label="`Крок ${index + 1}: вище`"
            :disabled="!index"
            @click="moveUp(index)"
          />
          <VBtn
            size="x-small"
            variant="text"
            icon="mdi-delete-outline"
            :aria-label="`Крок ${index + 1}: видалити`"
            @click="remove(index)"
          />
        </div>
        <p v-if="issueOf(index, IssueField.Target)" class="text-error text-caption" role="alert">
          {{ issueOf(index, IssueField.Target)?.message }}
        </p>
        <FormulaEditor
          :model-value="step.expression"
          :issue="issueOf(index, IssueField.Expression)"
          :label="`Крок ${index + 1}: вираз`"
          no-autofocus
          @update:model-value="change(index, { expression: $event })"
          @commit="emit('commit')"
        />
      </li>
    </ol>
    <p v-for="issue in otherIssues" :key="issue.message" class="text-error text-caption" role="alert">
      {{ issue.message }}
    </p>
    <VBtn size="small" variant="text" prepend-icon="mdi-plus" @click="add">Додати крок</VBtn>
  </div>
</template>

<style scoped>
.steps-editor {
  list-style: none;
}
.steps-editor__step {
  margin-bottom: 10px;
}
.steps-editor__row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: var(--flow-font-size, 12px);
}
.steps-editor__target {
  flex: 0 1 240px;
  min-width: 0;
  height: 32px;
  padding: 0 8px;
}
</style>
