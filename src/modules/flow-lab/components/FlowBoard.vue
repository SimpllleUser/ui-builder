<script setup lang="ts">
import { useFlowContext } from '../model/flowContext'
import { entitiesOf, EntityKind } from '../model/schema'
import FlowColumn from './FlowColumn.vue'
import ValueBar from './ValueBar.vue'

const flow = useFlowContext()
/** Values are compact chips; only what has logic gets a column of blocks. */
const CHIP_ROWS = [EntityKind.Constant, EntityKind.Source] as const
const COLUMNS = [EntityKind.Computation, EntityKind.Action]
</script>

<template>
  <ValueBar v-for="kind in CHIP_ROWS" :key="kind" :kind="kind" />
  <VRow dense class="mt-1">
    <VCol v-for="kind in COLUMNS" :key="kind" cols="12" md="6">
      <FlowColumn :kind="kind" :entities="entitiesOf(flow.schema.value, kind)" />
    </VCol>
  </VRow>
</template>
