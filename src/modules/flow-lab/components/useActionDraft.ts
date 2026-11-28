import { computed, ref } from 'vue'
import type { Flow } from '../model/useFlow'
import { PatchKind, type FlowPatch } from '../model/patches'
import { EntityKind, TriggerKind, type AssignStep, type FlowEntity, type Trigger } from '../model/schema'
import type { SchemaIssue } from '../model/validate'

/** A step being edited. The id keeps each row's input state with its step when rows move. */
export interface StepDraft extends AssignStep {
  id: number
}

/** All fields as typed, so switching to manual and back loses nothing. */
export interface TriggerDraft {
  kind: TriggerKind
  path: string
  debounce: string
}

export interface ActionDraft {
  trigger: TriggerDraft
  steps: StepDraft[]
}

let lastId = 0
export const stepDraft = ({ target, expression }: AssignStep): StepDraft => ({ id: ++lastId, target, expression })

const triggerDraft = (trigger: Trigger): TriggerDraft =>
  trigger.kind === TriggerKind.Change
    ? { kind: trigger.kind, path: trigger.path, debounce: String(trigger.debounceMs ?? '') }
    : { kind: trigger.kind, path: '', debounce: '' }

const toTrigger = ({ kind, path, debounce }: TriggerDraft): Trigger =>
  kind === TriggerKind.Manual
    ? { kind }
    : { kind, path: path.trim(), debounceMs: debounce.trim() ? Number(debounce) : undefined }

/** The trigger and steps of an action while they are being edited. */
export function useActionDraft(flow: Flow, entity: () => FlowEntity) {
  /** Null while not editing. */
  const draft = ref<ActionDraft | null>(null)
  const patch = ({ trigger, steps }: ActionDraft): FlowPatch => ({
    kind: PatchKind.SetAction,
    name: entity().name,
    trigger: toTrigger(trigger),
    steps: steps.map(({ target, expression }) => ({ target, expression })),
  })
  const issues = computed<SchemaIssue[]>(() => (draft.value ? flow.check(patch(draft.value)) : []))
  const start = () => {
    const current = entity()
    if (current.kind === EntityKind.Action)
      draft.value = { trigger: triggerDraft(current.trigger), steps: current.steps.map(stepDraft) }
  }
  const save = () => {
    if (draft.value && !flow.apply(patch(draft.value)).length) draft.value = null
  }
  const cancel = () => {
    draft.value = null
  }
  const isEditing = computed(() => draft.value !== null)
  const canSave = computed(() => !issues.value.length)
  return { draft, issues, isEditing, canSave, start, save, cancel }
}
