<script setup lang="ts">
import { computed } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { EntityKind, type FlowEntity } from '../model/schema'
import type { SchemaIssue } from '../model/validate'
import AssignSteps from './AssignSteps.vue'
import FormulaEditor from './FormulaEditor.vue'
import FormulaView from './FormulaView.vue'
import StepsEditor from './StepsEditor.vue'
import TriggerEditor from './TriggerEditor.vue'
import type { ActionDraft, StepDraft, TriggerDraft } from './useActionDraft'

const props = defineProps<{ entity: FlowEntity; issue?: SchemaIssue; actionIssues: SchemaIssue[] }>()
const emit = defineEmits<{ commit: [] }>()
/** The formula being edited, or null. */
const draft = defineModel<string | null>('draft', { required: true })
/** The action being edited, or null. */
const action = defineModel<ActionDraft | null>('action', { required: true })
const changeAction = (part: { trigger: TriggerDraft } | { steps: StepDraft[] }) => {
  if (action.value) action.value = { ...action.value, ...part }
}
const flow = useFlowContext()
const error = computed(() => flow.errorOf(props.entity))
</script>

<template>
  <div>
    <template v-if="entity.kind === EntityKind.Computation">
      <FormulaEditor v-if="draft !== null" v-model="draft" :issue="issue" @commit="emit('commit')" />
      <FormulaView v-else :formula="entity.formula" />
    </template>
    <template v-else-if="entity.kind === EntityKind.Action">
      <template v-if="action !== null">
        <TriggerEditor
          :model-value="action.trigger"
          :action="entity.name"
          :issues="actionIssues"
          @update:model-value="changeAction({ trigger: $event })"
          @commit="emit('commit')"
        />
        <StepsEditor
          :model-value="action.steps"
          :action="entity.name"
          :issues="actionIssues"
          @update:model-value="changeAction({ steps: $event })"
          @commit="emit('commit')"
        />
      </template>
      <AssignSteps v-else :action="entity" />
    </template>
    <p v-if="error && draft === null" class="text-error text-caption" role="alert">{{ error }}</p>
  </div>
</template>
