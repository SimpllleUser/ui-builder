<script setup lang="ts">
import { TUTORIAL } from '../content/tutorial'
import { FunctionGroup } from '../formula'
import { useFlowContext } from '../model/flowContext'
import InlineText from './InlineText.vue'

const flow = useFlowContext()
// Taken from the registry, so a new function is documented without touching the tutorial.
const GROUP_TITLES: Record<FunctionGroup, string> = {
  [FunctionGroup.General]: 'Загальні',
  [FunctionGroup.Text]: 'Текст',
  [FunctionGroup.Number]: 'Числа',
  [FunctionGroup.List]: 'Списки',
  [FunctionGroup.Object]: 'Об’єкти',
}
const groups = Object.values(FunctionGroup).map(group => ({
  title: GROUP_TITLES[group],
  functions: [...flow.registry.values()].filter(item => item.group === group),
}))
</script>

<template>
  <div class="tutorial">
    <VExpansionPanels multiple :model-value="['flow']" variant="accordion">
      <VExpansionPanel v-for="section in TUTORIAL" :key="section.id" :value="section.id" :title="section.title">
        <VExpansionPanelText>
          <p v-for="text in section.paragraphs" :key="text" class="mb-2"><InlineText :text="text" /></p>
          <pre v-if="section.code" class="tutorial__code">{{ section.code }}</pre>
          <VTable v-if="section.table" density="compact" class="mb-2">
            <thead>
              <tr>
                <th v-for="title in section.table.head" :key="title">{{ title }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in section.table.rows" :key="index">
                <td v-for="(cell, column) in row" :key="column"><InlineText :text="cell" /></td>
              </tr>
            </tbody>
          </VTable>
          <ul v-if="section.bullets" class="tutorial__list">
            <li v-for="text in section.bullets" :key="text"><InlineText :text="text" /></li>
          </ul>
        </VExpansionPanelText>
      </VExpansionPanel>
      <VExpansionPanel value="functions" title="Функції">
        <VExpansionPanelText>
          <VTable density="compact">
            <thead>
              <tr>
                <th>Сигнатура</th>
                <th>Опис</th>
              </tr>
            </thead>
            <tbody v-for="group in groups" :key="group.title">
              <tr>
                <th colspan="2" scope="rowgroup">{{ group.title }}</th>
              </tr>
              <tr v-for="item in group.functions" :key="item.name">
                <td>
                  <code>{{ item.signature }}</code>
                </td>
                <td>{{ item.description }}</td>
              </tr>
            </tbody>
          </VTable>
        </VExpansionPanelText>
      </VExpansionPanel>
    </VExpansionPanels>
  </div>
</template>

<style scoped>
.tutorial {
  max-width: 900px;
}
.tutorial__code {
  margin-bottom: 8px;
  padding: 8px 12px;
  border-radius: 4px;
  background: rgba(var(--v-theme-on-surface), 0.06);
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
  overflow-x: auto;
}
.tutorial__list {
  padding-left: 18px;
}
</style>
