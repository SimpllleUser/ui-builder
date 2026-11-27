import { computed, ref } from 'vue'
import type { Flow } from '../model/useFlow'
import { PatchKind, type FlowPatch } from '../model/patches'
import { EntityKind, type FlowEntity } from '../model/schema'
import type { SchemaIssue } from '../model/validate'

/** The formula of a computation while it is being edited. */
export function useFormulaDraft(flow: Flow, entity: () => FlowEntity) {
  /** Null while not editing. */
  const draft = ref<string | null>(null)
  const patch = (formula: string): FlowPatch => ({ kind: PatchKind.SetFormula, name: entity().name, formula })
  const issue = computed<SchemaIssue | undefined>(() => {
    if (draft.value === null) return undefined
    const [first] = flow.check(patch(draft.value))
    // A problem found elsewhere (a cycle) has no place in this text.
    return first && first.entity !== entity().name ? { entity: first.entity, message: first.message } : first
  })
  const start = () => {
    const current = entity()
    if (current.kind === EntityKind.Computation) draft.value = current.formula
  }
  const save = () => {
    if (draft.value !== null && !flow.apply(patch(draft.value)).length) draft.value = null
  }
  const cancel = () => {
    draft.value = null
  }
  const isEditing = computed(() => draft.value !== null)
  const canSave = computed(() => !issue.value)
  return { draft, issue, isEditing, canSave, start, save, cancel }
}
