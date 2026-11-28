/**
 * The script being edited. It is saved only when applied, so a half-written line never reaches the project; what was
 * typed stays while the panel shows other scripts.
 */
import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { MAX_SCRIPT_LENGTH, ScriptLevel, useUiTreeStore, type ScriptTarget } from '../../../entities/ui-node'
import { syntaxProblemOfScript } from '../../../../../shared/lib/js-analysis'
import { loadDrafts, saveDrafts, type Drafts } from './draftStorage'

export function useScriptDraft(target: ComputedRef<ScriptTarget>, projectId: Ref<string>) {
  const store = useUiTreeStore()
  const drafts = ref<Drafts>({})
  watch(projectId, id => (drafts.value = loadDrafts(id)), { immediate: true })
  watch(drafts, next => saveDrafts(projectId.value, next), { deep: true })

  const saved = computed(() => {
    const { level, pageId, nodeId } = target.value
    if (level === ScriptLevel.Global) return store.project.script ?? ''
    if (level === ScriptLevel.Page) return store.project.pages.find(page => page.id === pageId)?.script ?? ''
    return (nodeId && store.findNodeById(nodeId)?.script) || ''
  })
  const key = computed(() => {
    const { level, pageId, nodeId } = target.value
    if (level === ScriptLevel.Global) return level
    return `${level}:${level === ScriptLevel.Page ? pageId : nodeId}`
  })

  const text = computed({
    get: () => drafts.value[key.value]?.text ?? saved.value,
    set: next => {
      const base = drafts.value[key.value]?.base ?? saved.value
      if (next === saved.value) delete drafts.value[key.value]
      else drafts.value[key.value] = { text: next, base }
    },
  })
  const isDirty = computed(() => text.value !== saved.value)
  /** The saved script changed under the draft, as Undo does. */
  const isOutdated = computed(() => {
    const draft = drafts.value[key.value]
    return !!draft && draft.base !== saved.value
  })
  const problem = computed(() => {
    if (text.value.length > MAX_SCRIPT_LENGTH) return `The code is longer than ${MAX_SCRIPT_LENGTH} characters.`
    return syntaxProblemOfScript(text.value)
  })

  const discard = () => void delete drafts.value[key.value]
  const apply = () => {
    if (!isDirty.value || problem.value) return
    const { level, pageId, nodeId } = target.value
    const wasSaved =
      level === ScriptLevel.Element
        ? !!nodeId && store.updateNodeLogic(nodeId, { script: text.value })
        : store.setScript(level === ScriptLevel.Page ? pageId : null, text.value)
    if (!wasSaved) return
    discard()
    // A running Preview shows the new code at once, keeping what was done in it.
    if (store.isPreviewMode) store.refreshPreview()
  }

  return { text, isDirty, isOutdated, problem, apply, discard }
}
