<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { inputValue } from '../../../../../shared/lib/dom'
import { VariableKind, type VariableState } from '../../../../../shared/lib/js-sandbox'
import JsValueTree from './JsValueTree.vue'

const props = defineProps<{
  variables: VariableState[]
  mocks: Record<string, string>
  problems: Record<string, string>
  /** What the code gives each variable, to start the temporary value from. */
  defaults: Record<string, string>
}>()
const emit = defineEmits<{ mock: [name: string, value: string]; unmock: [name: string] }>()

/** The row whose field is being edited. */
const editing = ref<string | null>(null)
const section = ref<HTMLElement>()

/** Data first, then what is derived from it. Functions have no value worth a row. */
const groups = computed(() =>
  [
    { title: 'Стан після виконання', kinds: [VariableKind.Ref, VariableKind.Reactive, VariableKind.Plain] },
    { title: 'Computed', kinds: [VariableKind.Computed] },
  ]
    .map(({ title, kinds }) => ({ title, variables: props.variables.filter(item => kinds.includes(item.kind)) }))
    .filter(group => group.variables.length),
)

const hasField = (name: string) => editing.value === name || !!props.mocks[name]
/** The default is only shown: nothing is replaced until it is changed. */
const shownIn = ({ name, initial }: VariableState) => props.mocks[name] ?? props.defaults[name] ?? initial

const open = async (name: string) => {
  editing.value = name
  await nextTick()
  const field = section.value?.querySelector<HTMLInputElement>(`[data-name="${CSS.escape(name)}"]`)
  field?.focus()
  field?.select()
}
const clear = (name: string) => {
  editing.value = null
  emit('unmock', name)
}
const leave = (name: string) => {
  if (editing.value === name) editing.value = null
  if (props.mocks[name] !== undefined && !props.mocks[name].trim()) emit('unmock', name)
}
</script>

<template>
  <section ref="section" aria-label="Змінні">
    <p v-if="!groups.length" class="text-caption">Тут з’являться змінні, оголошені в коді.</p>
    <table v-else class="variables">
      <thead class="sr-only">
        <tr>
          <th>Назва</th>
          <th>Тип</th>
          <th>Значення після виконання</th>
          <th>Тимчасове значення</th>
        </tr>
      </thead>
      <tbody v-for="group in groups" :key="group.title">
        <tr>
          <th colspan="4" scope="rowgroup" class="variables__group">{{ group.title }}</th>
        </tr>
        <tr
          v-for="variable in group.variables"
          :key="variable.name"
          :class="{ 'variables--mocked': mocks[variable.name] }"
        >
          <th scope="row">{{ variable.name }}</th>
          <td class="variables__kind">{{ variable.kind === VariableKind.Plain ? 'значення' : variable.kind }}</td>
          <td class="variables__value">
            <JsValueTree :text="variable.text" :nodes="variable.children" />
            <div v-if="variable.initial !== variable.text" class="variables__initial">було: {{ variable.initial }}</div>
            <div v-if="variable.dependsOn.length" class="variables__initial">
              залежить від: {{ variable.dependsOn.join(', ') }}
            </div>
          </td>
          <td class="variables__mock">
            <template v-if="hasField(variable.name)">
              <span class="variables__field flow-field">
                <input
                  :data-name="variable.name"
                  :value="shownIn(variable)"
                  :aria-label="`Тимчасове значення ${variable.name}`"
                  :aria-invalid="!!problems[variable.name]"
                  placeholder="100, 'abc', { qty: 5 }"
                  spellcheck="false"
                  autocomplete="off"
                  @input="emit('mock', variable.name, inputValue($event))"
                  @focus="editing = variable.name"
                  @blur="leave(variable.name)"
                  @keydown.esc="clear(variable.name)"
                />
                <button
                  type="button"
                  :aria-label="`Прибрати тимчасове значення ${variable.name}`"
                  title="Прибрати"
                  @mousedown.prevent
                  @click="clear(variable.name)"
                >
                  <VIcon icon="mdi-close" size="14" />
                </button>
              </span>
              <div v-if="problems[variable.name]" class="text-error" role="alert">{{ problems[variable.name] }}</div>
            </template>
            <button
              v-else
              type="button"
              class="variables__set"
              :aria-label="`Задати тимчасове значення ${variable.name}`"
              @click="open(variable.name)"
            >
              підмінити
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>

<style scoped>
/* As wide as its content, so a name, its value and the control stay next to each other. */
.variables {
  max-width: 100%;
  border-collapse: collapse;
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 12px;
  text-align: left;
}
.variables th,
.variables td {
  height: 30px;
  padding: 2px 16px 2px 8px;
  vertical-align: middle;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
}
.variables th.variables__group {
  padding-top: 10px;
  font-family: Roboto, sans-serif;
  font-size: 13px;
}
.variables__kind,
.variables__initial {
  opacity: 0.55;
}
.variables__value {
  min-width: 200px;
  max-width: 560px;
  overflow-wrap: anywhere;
}
.variables__mock {
  width: 360px;
}
.variables--mocked th,
.variables--mocked .variables__value {
  color: rgb(var(--v-theme-warning));
}
.variables__set {
  color: rgba(var(--v-theme-on-surface), 0.5);
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
.variables__set:hover,
.variables__set:focus-visible {
  color: rgb(var(--v-theme-primary));
}
.variables__field {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 6px;
}
.variables__field input {
  flex: 1;
  min-width: 0;
  color: inherit;
}
/* The box around the field shows the focus already. */
.variables__field input:focus-visible {
  outline: none;
}
</style>
