<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { EntityKind, type FlowEntity } from '../model/schema'
import { formatValue } from '../model/values'
import BlockBody from './BlockBody.vue'
import BlockDialog from './BlockDialog.vue'
import FlashValue from './FlashValue.vue'
import EditControls from './EditControls.vue'
import { KIND_VIEWS, tagOf } from './kinds'
import RenameButton from './RenameButton.vue'
import { useFormulaDraft } from './useFormulaDraft'
import { useActionDraft } from './useActionDraft'

const props = defineProps<{ entity: FlowEntity; isCollapsed: boolean }>()
const emit = defineEmits<{ toggle: [] }>()
const flow = useFlowContext()

const view = computed(() => KIND_VIEWS[props.entity.kind])
const error = computed(() => flow.errorOf(props.entity))
const headerValue = computed(() => {
  if (props.entity.kind === EntityKind.Action) return `кроків: ${props.entity.steps.length}`
  return error.value ? 'помилка' : formatValue(flow.valueOf(props.entity))
})
/** Computations flash when the engine's snapshot says they changed, the rest when what is shown does. */
const flashSignal = computed(() =>
  props.entity.kind === EntityKind.Computation ? (flow.changes.value[props.entity.name] ?? 0) : headerValue.value,
)

// Kept here, so neither collapsing nor enlarging the block loses what is being typed.
const formula = useFormulaDraft(flow, () => props.entity)
const action = useActionDraft(flow, () => props.entity)
const { draft: formulaDraft, issue } = formula
const { draft: actionDraft, issues: actionIssues } = action
/** Only computations and actions are blocks, and each edits its own thing. */
const editing = computed(() => (props.entity.kind === EntityKind.Action ? action : formula))
const isEditing = computed(() => editing.value.isEditing.value)
const canSave = computed(() => editing.value.canSave.value)
const start = () => editing.value.start()
const save = () => editing.value.save()
const cancel = () => editing.value.cancel()
const startInCard = () => {
  start()
  if (props.isCollapsed) emit('toggle')
}
const isEnlarged = ref(false)
const isAction = computed(() => props.entity.kind === EntityKind.Action)
/** An open action shows its steps, so counting them in the header would only repeat that. */
const showsValue = computed(() => !isAction.value || props.isCollapsed)
const run = () => flow.run(props.entity.name)
</script>

<template>
  <VCard
    variant="outlined"
    class="block"
    :class="{ 'block--wide': isEditing && !isCollapsed }"
    :style="{ '--block-accent': `var(--v-theme-${view.color})` }"
  >
    <div class="block__header">
      <button type="button" class="block__title" :aria-expanded="!isCollapsed" @click="emit('toggle')">
        <VIcon size="18" :icon="isCollapsed ? 'mdi-chevron-right' : 'mdi-chevron-down'" />
        <VIcon size="14" :icon="view.icon" :color="view.color" :title="tagOf(entity)" />
        <span class="block__name">{{ entity.name }}</span>
        <FlashValue v-show="showsValue" class="block__value" :class="{ 'text-error': error }" :signal="flashSignal">
          {{ headerValue }}
        </FlashValue>
      </button>
      <VBtn
        v-if="isAction && !isEditing"
        size="x-small"
        density="comfortable"
        variant="text"
        icon="mdi-play"
        :color="view.color"
        :aria-label="`Запустити ${entity.name}`"
        title="Запустити"
        @click="run"
      />
      <RenameButton class="block__extra" :name="entity.name" />
      <EditControls :is-editing="isEditing" :can-save="canSave" @start="startInCard" @save="save" @cancel="cancel" />
      <VBtn
        class="block__extra"
        size="x-small"
        density="comfortable"
        variant="text"
        icon="mdi-arrow-expand"
        :aria-label="`Збільшити ${entity.name}`"
        title="Збільшити"
        @click="isEnlarged = true"
      />
    </div>

    <!-- Stays while enlarged too: taking it out would shrink the block and move everything below it. -->
    <BlockBody
      v-show="!isCollapsed"
      v-model:draft="formulaDraft"
      v-model:action="actionDraft"
      class="block__body"
      :entity="entity"
      :issue="issue"
      :action-issues="actionIssues"
      @commit="save"
    />
    <BlockDialog v-model="isEnlarged" :title="entity.name" :value="headerValue">
      <template #actions>
        <VChip size="x-small" variant="tonal" :color="view.color">{{ tagOf(entity) }}</VChip>
        <VBtn v-if="isAction && !isEditing" size="small" variant="tonal" prepend-icon="mdi-play" @click="run">
          Запустити
        </VBtn>
        <RenameButton :name="entity.name" />
        <EditControls :is-editing="isEditing" :can-save="canSave" @start="start" @save="save" @cancel="cancel" />
      </template>
      <BlockBody
        v-model:draft="formulaDraft"
        v-model:action="actionDraft"
        :entity="entity"
        :issue="issue"
        :action-issues="actionIssues"
        @commit="save"
      />
    </BlockDialog>
  </VCard>
</template>

<style scoped>
.block {
  min-width: 0;
  border-color: rgba(var(--v-theme-on-surface), 0.2);
  border-left: 3px solid rgb(var(--block-accent));
  background: rgba(var(--v-theme-on-surface), 0.04);
}
.block__header {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 1px 4px;
  background: rgba(var(--v-theme-on-surface), 0.07);
}
.block__title {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 6px;
  min-width: 0;
  min-height: 26px;
  text-align: left;
}
.block__name,
.block__value {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.block__name {
  font-weight: 600;
}
.block__name {
  min-width: 0;
}
/* The value has to stay readable, so a long name gives way first. */
.block__value {
  flex-shrink: 0;
  max-width: 50%;
  margin-left: auto;
  padding: 0 4px;
}
.block__body {
  padding: 4px 8px 6px 34px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}
/* Rarely needed, so they wait for the pointer or the keyboard. Touch screens have no hover and keep them. */
@media (hover: hover) {
  .block__extra {
    opacity: 0;
  }
  .block__header:hover .block__extra,
  .block__header:focus-within .block__extra {
    opacity: 1;
  }
}
</style>
