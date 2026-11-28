<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { PatchKind } from '../model/patches'
import type { EntityKind, FlowEntity } from '../model/schema'
import FlowBlock from './FlowBlock.vue'
import { KIND_VIEWS } from './kinds'

const props = defineProps<{ kind: EntityKind; entities: FlowEntity[] }>()
const flow = useFlowContext()

const view = computed(() => KIND_VIEWS[props.kind])
/** By identity rather than name, so renaming a block keeps it collapsed. */
const collapsed = ref(new Set<number>())
const isAllCollapsed = computed(() => props.entities.every(entity => collapsed.value.has(flow.keyOf(entity.name))))
const toggle = (key: number) => {
  if (!collapsed.value.delete(key)) collapsed.value.add(key)
}
const toggleAll = () => {
  collapsed.value = new Set(isAllCollapsed.value ? [] : props.entities.map(entity => flow.keyOf(entity.name)))
}

const addError = ref('')
const add = () => {
  const [issue] = flow.apply({ kind: PatchKind.AddEntity, entity: props.kind })
  addError.value = issue?.message ?? ''
}
</script>

<template>
  <section class="column" :aria-label="view.title">
    <header class="column__header">
      <h2 class="text-subtitle-2">{{ view.title }}</h2>
      <VChip size="x-small">{{ entities.length }}</VChip>
      <VSpacer />
      <VBtn size="x-small" variant="text" :disabled="!entities.length" @click="toggleAll">
        {{ isAllCollapsed && entities.length ? 'Розгорнути всі' : 'Згорнути всі' }}
      </VBtn>
      <VBtn size="x-small" variant="text" icon="mdi-plus" :aria-label="`Додати: ${view.title}`" @click="add" />
    </header>
    <p v-if="addError" class="text-error text-caption" role="alert">{{ addError }}</p>
    <div class="column__blocks">
      <FlowBlock
        v-for="entity in entities"
        :key="flow.keyOf(entity.name)"
        :entity="entity"
        :is-collapsed="collapsed.has(flow.keyOf(entity.name))"
        @toggle="toggle(flow.keyOf(entity.name))"
      />
    </div>
  </section>
</template>

<style scoped>
.column__header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
/* Blocks are narrow cards that share a row when the column has room for more than one. */
.column {
  container-type: inline-size;
}
.column__blocks {
  --block-gap: 10px;
  --per-row: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--block-gap);
}
.column__blocks > .block {
  flex: 0 0 calc((100% - (var(--per-row) - 1) * var(--block-gap)) / var(--per-row));
}
/* A formula is one line, so a block being edited takes a whole row. */
.column__blocks > .block.block--wide {
  flex-basis: 100%;
}
/* The block before it takes what that leaves empty in its own row, so nothing has to change places. */
.column__blocks > .block:has(+ .block--wide) {
  flex-grow: 1;
}
@container (min-width: 570px) {
  .column__blocks {
    --per-row: 2;
  }
}
@container (min-width: 860px) {
  .column__blocks {
    --per-row: 3;
  }
}
@container (min-width: 1150px) {
  .column__blocks {
    --per-row: 4;
  }
}
</style>
