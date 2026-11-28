<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { PatchKind } from '../model/patches'
import { EntityKind, SourceKind, type ValueEntity } from '../model/schema'
import { formatValue } from '../model/values'
import FlashValue from './FlashValue.vue'
import { KIND_VIEWS, tagOf } from './kinds'
import ValueForm from './ValueForm.vue'

const props = defineProps<{ entity: ValueEntity }>()
const flow = useFlowContext()
const isOpen = ref(false)
const value = computed(() => formatValue(flow.valueOf(props.entity)))
const view = computed(() => KIND_VIEWS[props.entity.kind])
const icon = computed(() =>
  props.entity.kind === EntityKind.Source && props.entity.source === SourceKind.Reactive
    ? 'mdi-code-braces'
    : view.value.icon,
)

/** Why the entity could not be removed: something still uses it. */
const removeError = ref('')
const remove = () => {
  const issues = flow.apply({ kind: PatchKind.RemoveEntity, name: props.entity.name })
  const users = [...new Set(issues.map(issue => issue.entity))]
  removeError.value = users.length ? `Не видалено: «${props.entity.name}» використовують ${users.join(', ')}.` : ''
}
/**
 * A chip hides itself on close unless its visibility is fully controlled, which needs this listener.
 * Whether it goes away is decided by the schema alone: removal may be refused.
 */
const keepShown = () => {}
// Once the schema has changed, the reason may no longer hold.
watch(flow.schema, () => (removeError.value = ''))
</script>

<template>
  <VMenu v-model="isOpen" :close-on-content-click="false" location="bottom start">
    <template #activator="{ props: menu }">
      <VChip
        v-bind="menu"
        class="value-chip"
        closable
        :close-label="`Видалити ${entity.name}`"
        :model-value="true"
        @update:model-value="keepShown"
        @click:close="remove"
        size="small"
        variant="tonal"
        :color="view.color"
        :prepend-icon="icon"
        :title="`${tagOf(entity)} ${entity.name}: переглянути та змінити`"
      >
        <b class="mr-1">{{ entity.name }}</b>
        <FlashValue class="value-chip__value" :signal="value">{{ value }}</FlashValue>
      </VChip>
    </template>
    <ValueForm :kind="entity.kind" :entity="entity" @close="isOpen = false" />
  </VMenu>
  <span v-if="removeError" class="value-chip__error text-error text-caption" role="alert">{{ removeError }}</span>
</template>

<style scoped>
/* A line of its own under the row, so the chips do not jump aside. */
.value-chip__error {
  order: 1;
  width: 100%;
}
.value-chip {
  font-family: 'JetBrains Mono Variable', monospace;
}
.value-chip__value {
  max-width: 120px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
