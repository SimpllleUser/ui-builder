<script setup lang="ts">
import { ref, watch } from 'vue'
import { toScriptSetup } from '../../../../../shared/lib/js-language'
import { type Snippet } from '../model/snippets'
import NameMenu from './NameMenu.vue'

const props = defineProps<{ snippets: Snippet[]; active: Snippet; removed: Snippet | null }>()
defineEmits<{
  select: [id: number]
  add: []
  sample: []
  rename: [name: string]
  remove: []
  restore: []
}>()

enum CopyState {
  Idle = 'idle',
  Done = 'done',
  Unreadable = 'unreadable',
  Denied = 'denied',
}

const COPY_TEXT: Record<CopyState, string> = {
  [CopyState.Idle]: '',
  [CopyState.Done]: 'Скопійовано',
  [CopyState.Unreadable]: 'Спершу виправте синтаксис',
  [CopyState.Denied]: 'Браузер не дав записати в буфер обміну',
}

const copyState = ref(CopyState.Idle)
watch(
  () => props.active.code,
  () => (copyState.value = CopyState.Idle),
)

const copy = async () => {
  let text: string
  try {
    text = toScriptSetup(props.active.code)
  } catch {
    copyState.value = CopyState.Unreadable
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    copyState.value = CopyState.Done
  } catch {
    copyState.value = CopyState.Denied
  }
}
</script>

<template>
  <div class="snippets" aria-label="Фрагменти коду">
    <VChip
      v-for="snippet in snippets"
      :key="snippet.id"
      size="small"
      :variant="snippet.id === active.id ? 'flat' : 'outlined'"
      :color="snippet.id === active.id ? 'primary' : undefined"
      :aria-pressed="snippet.id === active.id"
      @click="$emit('select', snippet.id)"
    >
      {{ snippet.name }}
    </VChip>
    <VBtn
      size="x-small"
      variant="text"
      icon="mdi-plus"
      aria-label="Новий фрагмент"
      title="Новий фрагмент"
      @click="$emit('add')"
    />
    <NameMenu :initial="active.name" label="Назва фрагмента" @save="$emit('rename', $event)">
      <template #default="{ menu }">
        <VBtn
          v-bind="menu"
          size="x-small"
          variant="text"
          icon="mdi-form-textbox"
          aria-label="Перейменувати фрагмент"
          title="Перейменувати фрагмент"
        />
      </template>
    </NameMenu>
    <VBtn
      size="x-small"
      variant="text"
      icon="mdi-delete-outline"
      aria-label="Видалити фрагмент"
      title="Видалити фрагмент"
      :disabled="snippets.length < 2"
      @click="$emit('remove')"
    />
    <VBtn v-if="removed" size="small" variant="tonal" prepend-icon="mdi-undo" @click="$emit('restore')">
      Повернути «{{ removed.name }}»
    </VBtn>
    <VSpacer />
    <span class="text-caption" role="status">{{ COPY_TEXT[copyState] }}</span>
    <VBtn size="small" variant="text" prepend-icon="mdi-content-copy" @click="copy"
      >Скопіювати як &lt;script setup&gt;</VBtn
    >
    <VBtn size="small" variant="text" @click="$emit('sample')">Вставити приклад</VBtn>
  </div>
</template>

<style scoped>
.snippets {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}
</style>
