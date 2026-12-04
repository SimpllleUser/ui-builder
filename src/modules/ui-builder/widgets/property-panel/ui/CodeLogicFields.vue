<script setup lang="ts">
import { computed, watch } from 'vue'
import {
  BranchKind,
  expressionScope,
  loopNames,
  ScriptLevel,
  useUiTreeStore,
  type UiNode,
} from '../../../entities/ui-node'
import { CodeField } from '../../../../../shared/ui/code-editor'
import { ScriptButton } from '../../../features/edit-script'
import { syntaxProblemOfExpression } from '../../../../../shared/lib/js-analysis'
import { useCheckedDrafts } from '../../../../../shared/lib/useCheckedDrafts'

/** What a project with code adds to an element: else branches, visibility, names of a repeat and its own code. */
const props = defineProps<{ node: UiNode }>()
const store = useUiTreeStore()

enum Field {
  VShow = 'vShow',
  Item = 'item',
  Index = 'index',
  Key = 'key',
}

const branches = [
  { title: 'On its own', value: null },
  { title: 'Else if (needs a condition)', value: BranchKind.ElseIf },
  { title: 'Else', value: BranchKind.Else },
]
const setBranch = (branch: BranchKind | null) => store.updateNodeLogic(props.node.id, { branch })

const NAME = /^[A-Za-z_$][\w$]*$/
const drafts = useCheckedDrafts(
  (field, value) => {
    if (!value.trim()) return null
    if (field === Field.Item || field === Field.Index) return NAME.test(value) ? null : 'Use letters and digits.'
    return syntaxProblemOfExpression(value)
  },
  (field, value) => {
    if (field === Field.VShow) store.updateNodeLogic(props.node.id, { vShow: value })
    else store.updateNodeLogic(props.node.id, { loop: { ...props.node.loop, [field]: value } })
  },
)
watch(() => props.node.id, drafts.reset)

/** `v-show` and the key are evaluated on the element, so they see its own names too. */
const scope = computed(() => expressionScope(store.project, store.activePageId, props.node.id, { withOwnScript: true }))
const names = computed(() => loopNames(props.node))
const loopFields = computed(() => [
  { field: Field.Item, label: 'Name of one item', value: props.node.loop?.item, placeholder: names.value.item },
  { field: Field.Index, label: 'Name of its number', value: props.node.loop?.index, placeholder: names.value.index },
  { field: Field.Key, label: 'Key', value: props.node.loop?.key, placeholder: `${names.value.item}.id` },
])
</script>

<template>
  <div class="code-logic">
    <VSelect
      :model-value="node.branch ?? null"
      :items="branches"
      label="Chained to the element before"
      variant="outlined"
      density="compact"
      hide-details
      @update:model-value="setBranch"
    />
    <CodeField
      :model-value="drafts.shown(Field.VShow, node.vShow)"
      :scope="scope"
      :error-messages="drafts.errorOf(Field.VShow)"
      label="Visible when (v-show)"
      @update:model-value="value => drafts.edit(Field.VShow, value)"
      @commit="drafts.commit(Field.VShow)"
    />
    <template v-if="node.vFor">
      <CodeField
        v-for="item in loopFields"
        :key="item.field"
        :model-value="drafts.shown(item.field, item.value)"
        :scope="item.field === Field.Key ? scope : null"
        :error-messages="drafts.errorOf(item.field)"
        :label="item.label"
        :placeholder="item.placeholder"
        persistent-placeholder
        @update:model-value="value => drafts.edit(item.field, value)"
        @commit="drafts.commit(item.field)"
      />
    </template>
    <ScriptButton :level="ScriptLevel.Element" />
  </div>
</template>

<style scoped>
.code-logic {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 8px;
}
</style>
