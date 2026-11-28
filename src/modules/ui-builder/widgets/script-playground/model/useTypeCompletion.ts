import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { CompletionItem, Description, TypeClient } from '../../../../../shared/lib/js-language'

/** Completion opens by itself while a name or a member is being typed. */
const TYPING_MEMBER_OR_NAME = /(?:[A-Za-z_$][\w$]*|[\w$)\]'"`]\??\.)$/

interface Request {
  code: string
  position: number
}

/** The items TypeScript offers at the cursor, and the description of the selected one. */
export function useTypeCompletion(client: TypeClient, code: Ref<string>, position: Ref<number>) {
  const isOpen = ref(false)
  /** Opened with Ctrl+Space, so it also offers everything where nothing is typed yet. */
  const isAsked = ref(false)
  const answer = shallowRef<(Request & { items: CompletionItem[] }) | null>(null)
  const selected = ref(0)
  const description = shallowRef<Description | null>(null)

  const request = computed<Request | null>(() => {
    if (!isOpen.value) return null
    const before = code.value.slice(0, position.value)
    if (!isAsked.value && !TYPING_MEMBER_OR_NAME.test(before)) return null
    return { code: code.value, position: position.value }
  })

  /** Only what was asked for the code as it is now: an older answer would replace the wrong text. */
  const items = computed(() => {
    const current = request.value
    const known = answer.value
    return current && known && known.code === current.code && known.position === current.position ? known.items : []
  })
  const current = computed(() => items.value[selected.value])

  watch(request, async next => {
    if (!next) return
    const found = await client.complete(next.code, next.position)
    selected.value = 0
    answer.value = { ...next, items: found }
  })
  watch(current, async item => {
    description.value = null
    const asked = request.value
    if (!item || !asked) return
    const found = await client.describe(asked.code, asked.position, item.label)
    if (current.value === item) description.value = found
  })

  const close = () => {
    isOpen.value = false
    isAsked.value = false
  }
  const open = (asked = false) => {
    isOpen.value = true
    isAsked.value = asked
  }
  const move = (step: number) => {
    const count = items.value.length
    selected.value = (selected.value + step + count) % count
  }

  return { items, selected, current, description, open, close, move }
}
