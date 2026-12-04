/** What the keys do in the code field: writing text, and the shortcuts of the completion list. */
import { nextTick, type Ref } from 'vue'
import {
  deletePair,
  newLine,
  shiftLines,
  toggleComment,
  typePair,
  type CompletionItem,
  type TextEdit,
} from '../../lib/js-language'
import type { useTypeCompletion } from './useTypeCompletion'

const INDENT = '  '

interface EditorKeys {
  field: Ref<HTMLTextAreaElement | undefined>
  text: Ref<string>
  completion: ReturnType<typeof useTypeCompletion>
  /** Reads the cursor and the scroll position back from the field. */
  sync(): void
  commit(): void
}

export function useEditorKeys({ field, text, completion, sync, commit }: EditorKeys) {
  const { current, open, close, move } = completion
  /** Set while the editor itself writes, so that it does not open the completion for its own text. */
  let isReplacing = false

  const type = () => {
    text.value = field.value?.value ?? ''
    sync()
    if (!isReplacing) open()
  }
  const replace = async (inserted: string, from?: number, to?: number) => {
    const input = field.value
    if (!input) return
    input.setSelectionRange(from ?? input.selectionStart, to ?? input.selectionEnd)
    isReplacing = true
    // Deprecated, but still the only way to change a field so that Ctrl/⌘+Z can take it back.
    const isTyped = document.execCommand(inserted ? 'insertText' : 'delete', false, inserted)
    if (!isTyped) input.setRangeText(inserted, input.selectionStart, input.selectionEnd, 'end')
    isReplacing = false
    text.value = input.value
    await nextTick()
    sync()
  }
  const insert = (item: CompletionItem) => {
    close()
    field.value?.focus()
    return replace(item.insert, item.from, item.to)
  }
  /** Writes an edit worked out from the text, or only moves the cursor. */
  const apply = async ({ from, to, text: inserted, selectionStart, selectionEnd }: TextEdit) => {
    if (inserted || from !== to) await replace(inserted, from, to)
    field.value?.setSelectionRange(selectionStart, selectionEnd)
    sync()
  }
  const editWith = (work: (code: string, start: number, end: number) => TextEdit | null): (() => void) | undefined => {
    const input = field.value
    if (!input) return undefined
    const edit = work(text.value, input.selectionStart, input.selectionEnd)
    if (!edit) return undefined
    return () => {
      close()
      apply(edit)
    }
  }
  /** Tab moves selected lines instead of replacing them; with nothing to move out, Shift+Tab leaves as usual. */
  const shift = (isOutdent: boolean) => {
    const input = field.value
    if (!isOutdent && input && input.selectionStart === input.selectionEnd) return () => replace(INDENT)
    return editWith((code, start, end) => shiftLines(code, start, end, isOutdent))
  }

  const listKeys: Record<string, () => void> = {
    Enter: () => current.value && insert(current.value),
    Tab: () => current.value && insert(current.value),
    ArrowUp: () => move(-1),
    ArrowDown: () => move(1),
    Escape: close,
  }
  const openByHand = () => {
    sync()
    open(true)
  }

  /** What a key press should do, or undefined to leave it to the field. */
  const handlerOf = (event: KeyboardEvent): (() => void) | undefined => {
    const isCommand = event.ctrlKey || event.metaKey
    if (event.key === 'Enter' && isCommand) return () => (close(), commit())
    if (event.code === 'Space' && event.ctrlKey) return openByHand
    if (isCommand && event.code === 'Slash') return editWith(toggleComment)
    // Before the check below: on some layouts brackets are typed with Alt, which Windows reports with Ctrl.
    if (!event.metaKey && (!event.ctrlKey || event.altKey) && !event.isComposing && event.key.length === 1) {
      const paired = editWith((code, start, end) => typePair(code, start, end, event.key))
      if (paired) return paired
    }
    if (isCommand || event.altKey) return undefined
    if (event.key === 'Backspace') return editWith(deletePair)
    if (event.key === 'Tab' && event.shiftKey) return shift(true)
    if (event.shiftKey) return undefined
    if (current.value && listKeys[event.key]) return listKeys[event.key]
    if (event.key === 'Enter') return editWith(newLine)
    if (event.key === 'Tab') return shift(false)
    return undefined
  }

  const handleKey = (event: KeyboardEvent) => {
    const handle = handlerOf(event)
    if (!handle) return
    event.preventDefault()
    event.stopPropagation()
    handle()
  }

  return { type, insert, handleKey }
}
