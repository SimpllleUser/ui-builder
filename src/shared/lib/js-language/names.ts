/** Names in code as it is being typed or pointed at. Works on the text alone, so also on unfinished code. */
const WORD_CHARACTER = /[\p{L}\p{N}_$]/u

/** The name at a position that stands on its own: not a property after a dot, not a number. */
export function nameAt(code: string, position: number): string | null {
  if (!WORD_CHARACTER.test(code[position] ?? '')) return null
  let from = position
  while (from > 0 && WORD_CHARACTER.test(code[from - 1])) from--
  let to = position
  while (to < code.length && WORD_CHARACTER.test(code[to])) to++
  const isProperty = code[from - 1] === '.' && code[from - 2] !== '.'
  return isProperty || /\d/.test(code[from]) ? null : code.slice(from, to)
}

const NAME_OR_MEMBER_BEING_TYPED = /(?:[A-Za-z_$][\w$]*|[\w$)\]'"`]\??\.)$/

/** Whether the text before the cursor ends in a name or a dot after something: there completion opens by itself. */
export const isTypingName = (before: string) => NAME_OR_MEMBER_BEING_TYPED.test(before)
