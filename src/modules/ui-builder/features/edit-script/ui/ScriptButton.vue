<script setup lang="ts">
import { computed } from 'vue'
import { ScriptLevel, useUiTreeStore } from '../../../entities/ui-node'
import { useScriptPanel } from '../model/useScriptPanel'

/** Opens the code panel on one level; a dot says there is code already. */
const props = defineProps<{ level: ScriptLevel }>()
const store = useUiTreeStore()
const { open } = useScriptPanel()

const TITLES: Record<ScriptLevel, string> = {
  [ScriptLevel.Global]: 'Global code',
  [ScriptLevel.Page]: 'Page code',
  [ScriptLevel.Element]: 'Element code',
}
const hasCode = computed(() => {
  if (props.level === ScriptLevel.Global) return !!store.project.script
  if (props.level === ScriptLevel.Page)
    return !!store.project.pages.find(page => page.id === store.activePageId)?.script
  return !!(store.selectedNodeId && store.findNodeById(store.selectedNodeId)?.script)
})
</script>

<template>
  <VBtn size="small" variant="tonal" prepend-icon="mdi-code-braces" @click="open(level)">
    {{ TITLES[level] }}
    <VIcon v-if="hasCode" icon="mdi-circle-small" aria-label="has code" />
  </VBtn>
</template>
