<script setup lang="ts">
import { computed, ref } from 'vue'
import { useFlowContext } from '../model/flowContext'
import { entitiesOf, type ValueEntity } from '../model/schema'
import { KIND_VIEWS } from './kinds'
import ValueChip from './ValueChip.vue'
import ValueForm from './ValueForm.vue'

const props = defineProps<{ kind: ValueEntity['kind'] }>()
const flow = useFlowContext()
const entities = computed(() => entitiesOf(flow.schema.value, props.kind))
const title = computed(() => KIND_VIEWS[props.kind].title)
const isAdding = ref(false)
</script>

<template>
  <section class="value-bar" :aria-label="title">
    <h2 class="value-bar__title text-subtitle-2">{{ title }}</h2>
    <ValueChip v-for="entity in entities" :key="flow.keyOf(entity.name)" :entity="entity" />
    <VMenu v-model="isAdding" :close-on-content-click="false" location="bottom start">
      <template #activator="{ props: menu }">
        <VChip v-bind="menu" size="small" variant="outlined" prepend-icon="mdi-plus" :aria-label="`Додати: ${title}`">
          Додати
        </VChip>
      </template>
      <ValueForm :kind="kind" @close="isAdding = false" />
    </VMenu>
  </section>
</template>

<style scoped>
.value-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
}
/* The same width for both titles, so the chips of the two rows start in one line. */
.value-bar__title {
  min-width: 90px;
}
</style>
