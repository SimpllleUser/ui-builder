<script setup lang="ts">
import { computed } from 'vue'
import {
  ChangeKind,
  useUiTreeStore,
  type ElementChange,
  type Interaction,
  type ValueChange,
} from '../../../entities/ui-node'

/** What was done in Preview and what it changed. Pointing at a variable or an element shows it on the page. */
const store = useUiTreeStore()
const newestFirst = computed(() => [...store.scriptInteractions].reverse())

const CHANGE_LABELS: Record<ChangeKind, string> = {
  [ChangeKind.Changed]: 'updated',
  [ChangeKind.Added]: 'appeared',
  [ChangeKind.Removed]: 'gone',
}

const nameOf = (id: string) => store.scriptElements.get(id)?.name ?? 'element'

/** Elements by what happened to them and their name, so ten rows are one item. */
function groups(changes: ElementChange[]) {
  const found = new Map<string, { label: string; keys: string[] }>()
  for (const { id, key, kind } of changes) {
    const label = `${CHANGE_LABELS[kind]}: ${nameOf(id)}`
    const group = found.get(label) ?? { label, keys: [] }
    group.keys.push(key)
    found.set(label, group)
  }
  return [...found.values()]
}

const variableName = ({ name, owner }: ValueChange) => (owner ? `${nameOf(owner)} · ${name}` : name)
const markVariable = ({ name, copy }: ValueChange) => store.markScript({ variable: { name, copy } })
const isEmpty = (entry: Interaction) => !entry.variables.length && !entry.elements.length && !entry.page
</script>

<template>
  <details v-if="newestFirst.length" class="activity">
    <summary>Activity ({{ newestFirst.length }})</summary>
    <ol class="activity__list">
      <li v-for="entry in newestFirst" :key="entry.id" class="activity__entry">
        <div class="activity__title">{{ entry.title }}</div>
        <div v-if="entry.page" class="activity__row">went to the page {{ entry.page }}</div>
        <button
          v-for="change in entry.variables"
          :key="`${change.copy}:${change.name}`"
          type="button"
          class="activity__row activity__target activity__value"
          @mouseenter="markVariable(change)"
          @focus="markVariable(change)"
          @mouseleave="store.markScript(null)"
          @blur="store.markScript(null)"
        >
          <b>{{ variableName(change) }}</b> {{ change.before }} → {{ change.after }}
        </button>
        <div v-if="entry.elements.length" class="activity__row">
          <button
            v-for="group in groups(entry.elements)"
            :key="group.label"
            type="button"
            class="activity__target activity__element"
            @mouseenter="store.markScript({ keys: group.keys })"
            @focus="store.markScript({ keys: group.keys })"
            @mouseleave="store.markScript(null)"
            @blur="store.markScript(null)"
          >
            {{ group.label }}{{ group.keys.length > 1 ? ` × ${group.keys.length}` : '' }}
          </button>
        </div>
        <div v-if="isEmpty(entry)" class="activity__row text-medium-emphasis">nothing changed</div>
      </li>
    </ol>
  </details>
</template>

<style scoped>
.activity {
  max-width: 640px;
  margin: 0 auto 12px;
  font-size: 13px;
}
.activity summary {
  cursor: pointer;
}
.activity__list {
  max-height: 180px;
  overflow: auto;
  margin: 4px 0 0;
  padding: 0;
  list-style: none;
}
.activity__entry {
  padding: 4px 0;
  border-bottom: 1px solid rgba(var(--v-border-color), 0.15);
}
.activity__title {
  font-weight: 600;
}
.activity__row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.activity__value {
  width: 100%;
  text-align: left;
  overflow-wrap: anywhere;
}
.activity__target:hover,
.activity__target:focus-visible {
  background: rgba(var(--v-theme-primary), 0.12);
}
.activity__element {
  text-decoration: underline dotted;
}
</style>
