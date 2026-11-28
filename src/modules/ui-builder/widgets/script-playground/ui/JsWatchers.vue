<script setup lang="ts">
import { WatcherKind, type WatcherState } from '../../../../../shared/lib/js-sandbox'

const props = defineProps<{ watchers: WatcherState[]; code: string }>()
defineEmits<{ line: [line: number] }>()

/** The line the watcher was set up on, as written: it says what is watched better than any name. */
const sourceOf = (line: number) => props.code.split('\n')[line - 1]?.trim() ?? ''
const firstShown = ({ count, calls }: WatcherState) => count - calls.length + 1
</script>

<template>
  <section v-if="watchers.length" aria-label="Історія watch">
    <h2 class="watchers__title">Історія watch</h2>
    <article v-for="(watcher, index) in watchers" :key="index" class="watcher">
      <header class="watcher__header">
        <code>{{ sourceOf(watcher.line) }}</code>
        <span class="watcher__meta">рядок {{ watcher.line }} · викликів: {{ watcher.count }}</span>
      </header>
      <p v-if="!watcher.count" class="watcher__meta">Не спрацьовував: те, за чим він стежить, не змінювалось.</p>
      <ol v-else class="watcher__calls">
        <li v-for="(call, position) in watcher.calls" :key="position">
          <span class="watcher__meta">{{ firstShown(watcher) + position }}.</span>
          <span v-if="watcher.kind === WatcherKind.Watch">
            <template v-if="call.from">{{ call.from }} → </template>{{ call.to }}
          </span>
          <span v-else>виконано</span>
          <span v-for="(log, line) in call.logs" :key="line" class="watcher__log">{{ log }}</span>
          <span v-if="call.triggeredBy.length" class="watcher__meta">
            запустив:
            <template v-for="(trigger, order) in call.triggeredBy" :key="order">
              {{ order ? ', ' : '' }}{{ trigger.path }}
              <button type="button" class="watcher__line" @click="$emit('line', trigger.line)">
                (рядок {{ trigger.line }})
              </button>
            </template>
          </span>
        </li>
      </ol>
    </article>
    <p class="watcher__meta">
      Кілька змін поспіль Vue зводить в один виклик. Щоб бачити кожну, додайте <code>{ flush: 'sync' }</code>.
    </p>
  </section>
</template>

<style scoped>
.watchers__title {
  margin: 12px 0 4px;
  font-size: 13px;
}
.watcher {
  margin-bottom: 8px;
  padding-left: 8px;
  border-left: 2px solid rgb(var(--v-theme-primary));
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.watcher__header {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.watcher__meta {
  opacity: 0.55;
  font-size: 12px;
}
.watcher__calls {
  list-style: none;
}
.watcher__calls li {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.watcher__line {
  color: rgb(var(--v-theme-primary));
}
.watcher__log {
  color: rgb(var(--v-theme-primary));
}
</style>
