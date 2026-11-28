<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { MAX_SCRIPT_LENGTH, useUiTreeStore } from '../../../entities/ui-node'
import { declarationsOf, syntaxProblemOfScript } from '../../../../../shared/lib/js-analysis'
import { ScriptLevel } from '../model/scriptLevel'

/** A button that opens the script of the project, of the current page or of one element. */
const props = defineProps<{ level: ScriptLevel; nodeId?: string }>()
const store = useUiTreeStore()

const page = computed(() => store.project.pages.find(item => item.id === store.activePageId))
const node = computed(() => (props.nodeId ? store.findNodeById(props.nodeId) : null))
const saved = computed(() => {
  if (props.level === ScriptLevel.Global) return store.project.script ?? ''
  if (props.level === ScriptLevel.Page) return page.value?.script ?? ''
  return node.value?.script ?? ''
})
const TITLES: Record<ScriptLevel, () => string> = {
  [ScriptLevel.Global]: () => 'Global code',
  [ScriptLevel.Page]: () => `Code of the page “${page.value?.name ?? ''}”`,
  [ScriptLevel.Element]: () => `Code of “${node.value?.name ?? ''}”`,
}

const isOpen = ref(false)
const text = ref('')
watch(isOpen, open => {
  if (open) text.value = saved.value
})
const problem = computed(() => {
  if (text.value.length > MAX_SCRIPT_LENGTH) return `The code is longer than ${MAX_SCRIPT_LENGTH} characters.`
  return syntaxProblemOfScript(text.value)
})
const names = computed(() => declarationsOf(text.value).map(binding => binding.name))

const save = () => {
  if (problem.value) return
  if (props.level === ScriptLevel.Element) {
    if (props.nodeId) store.updateNodeLogic(props.nodeId, { script: text.value })
  } else store.setScript(props.level === ScriptLevel.Page ? store.activePageId : null, text.value)
  isOpen.value = false
}
</script>

<template>
  <VBtn size="small" variant="tonal" prepend-icon="mdi-code-braces" @click="isOpen = true">
    {{ level === ScriptLevel.Global ? 'Global code' : level === ScriptLevel.Page ? 'Page code' : 'Element code' }}
    <VIcon v-if="saved" icon="mdi-circle-small" aria-label="has code" />
  </VBtn>
  <VDialog v-model="isOpen" max-width="760" scrollable>
    <VCard :title="TITLES[level]()">
      <VCardText>
        <VTextarea
          v-model="text"
          class="script"
          rows="16"
          variant="outlined"
          spellcheck="false"
          :aria-label="TITLES[level]()"
          :error-messages="problem ?? []"
          placeholder="const count = ref(0)&#10;const add = () => count.value++"
        />
        <p class="text-caption text-medium-emphasis">
          JavaScript with Vue: ref, reactive, computed, watch and functions.
          <template v-if="names.length">Elements can use: {{ names.join(', ') }}.</template>
        </p>
      </VCardText>
      <VCardActions>
        <VSpacer />
        <VBtn variant="text" @click="isOpen = false">Cancel</VBtn>
        <VBtn color="primary" variant="flat" :disabled="!!problem" @click="save">Save</VBtn>
      </VCardActions>
    </VCard>
  </VDialog>
</template>

<style scoped>
.script :deep(textarea) {
  font-family: 'JetBrains Mono Variable', monospace;
  font-size: 13px;
  line-height: 20px;
}
</style>
