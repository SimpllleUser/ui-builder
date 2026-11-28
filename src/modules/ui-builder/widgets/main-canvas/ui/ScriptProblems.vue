<script setup lang="ts">
import { useUiTreeStore } from '../../../entities/ui-node'
import { useOpenProblem } from '../../../features/edit-script'

/** What went wrong while the code of a project ran in Preview, and what it printed. */
const store = useUiTreeStore()
const nameOf = (nodeId: string) => store.scriptElements.get(nodeId)?.name
const openProblem = useOpenProblem()
</script>

<template>
  <VAlert
    v-if="store.scriptFailure"
    type="error"
    variant="tonal"
    density="compact"
    class="script-problems"
    :text="store.scriptFailure"
  />
  <VAlert
    v-else-if="store.scriptProblems.length"
    type="warning"
    variant="tonal"
    density="compact"
    class="script-problems"
    title="Problems in the code"
  >
    <ul>
      <li v-for="(problem, index) in store.scriptProblems" :key="index">
        <button v-if="problem.script && problem.line" type="button" @click="openProblem(problem.script, problem.line)">
          Line {{ problem.line }}:
        </button>
        <button v-else-if="nameOf(problem.nodeId)" type="button" @click="store.selectNode(problem.nodeId)">
          {{ nameOf(problem.nodeId) }}:
        </button>
        {{ problem.message }}
      </li>
    </ul>
  </VAlert>
  <details v-if="store.scriptLogs.length" class="script-problems">
    <summary>Console ({{ store.scriptLogs.length }})</summary>
    <pre>{{ store.scriptLogs.join('\n') }}</pre>
  </details>
</template>

<style scoped>
.script-problems {
  max-width: 640px;
  margin: 0 auto 12px;
  font-size: 13px;
}
.script-problems ul {
  padding-left: 16px;
}
.script-problems button {
  text-decoration: underline;
}
.script-problems pre {
  max-height: 120px;
  overflow: auto;
  white-space: pre-wrap;
}
</style>
