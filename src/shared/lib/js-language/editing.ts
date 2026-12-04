/** What the editor's keys do to the text. Pure: the component only applies the result to the field. */
const INDENT = '  '
const LEADING_INDENT = /^( {1,2}|\t)/
const COMMENT_MARK = /^(\s*)\/\/ ?/
const WORD_CHARACTER = /[\p{L}\p{N}_$]/u
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}', "'": "'", '"': '"', '`': '`' }
const CLOSERS: ReadonlySet<string> = new Set(Object.values(PAIRS))
const QUOTES: ReadonlySet<string> = new Set(["'", '"', '`'])

/** Replace `from..to` with `text`, then select `selectionStart..selectionEnd`. */
export interface TextEdit {
  from: number
  to: number
  text: string
  selectionStart: number
  selectionEnd: number
}

const caretAt = (from: number, to: number, text: string, caret: number): TextEdit => ({
  from,
  to,
  text,
  selectionStart: caret,
  selectionEnd: caret,
})

function lineRange(code: string, start: number, end: number) {
  const from = code.lastIndexOf('\n', start - 1) + 1
  // A selection ending right after a line break does not include the next line.
  const last = end > start && code[end - 1] === '\n' ? end - 1 : end
  const found = code.indexOf('\n', last)
  const to = found < 0 ? code.length : found
  return { from, to, lines: code.slice(from, to).split('\n') }
}

function rewriteLines(
  code: string,
  start: number,
  end: number,
  change: (lines: string[]) => string[],
): TextEdit | null {
  const { from, to, lines } = lineRange(code, start, end)
  const changed = change(lines)
  const text = changed.join('\n')
  if (text === code.slice(from, to)) return null
  const firstShift = changed[0].length - lines[0].length
  return {
    from,
    to,
    text,
    selectionStart: Math.max(from, start + firstShift),
    selectionEnd: Math.max(from, end + text.length - (to - from)),
  }
}

/** Moves every line the selection touches one level in or out. Null when there is nothing to move out. */
export const shiftLines = (code: string, start: number, end: number, isOutdent: boolean) =>
  rewriteLines(code, start, end, lines =>
    lines.map(line => (isOutdent ? line.replace(LEADING_INDENT, '') : line && INDENT + line)),
  )

/** Comments the selected lines, or uncomments them when all of them are comments already. */
export const toggleComment = (code: string, start: number, end: number) =>
  rewriteLines(code, start, end, lines => {
    const written = lines.filter(line => line.trim())
    if (written.length && written.every(line => COMMENT_MARK.test(line)))
      return lines.map(line => line.replace(COMMENT_MARK, '$1'))
    const indent = Math.min(...written.map(line => line.length - line.trimStart().length))
    return lines.map(line => (line.trim() ? `${line.slice(0, indent)}// ${line.slice(indent)}` : line))
  })

/**
 * Typing a bracket or a quote: closes it, wraps the selection, or steps over the one already there. Null when the
 * key should simply type itself.
 */
export function typePair(code: string, start: number, end: number, key: string): TextEdit | null {
  const next = code[end] ?? ''
  if (start === end && CLOSERS.has(key) && next === key) return caretAt(start, start, '', start + 1)
  const closer = PAIRS[key]
  if (!closer) return null
  if (start !== end) {
    const text = key + code.slice(start, end) + closer
    return { from: start, to: end, text, selectionStart: start + 1, selectionEnd: end + 1 }
  }
  const previous = code[start - 1] ?? ''
  const isApostrophe = QUOTES.has(key) && (WORD_CHARACTER.test(previous) || previous === key)
  if (WORD_CHARACTER.test(next) || isApostrophe) return null
  return caretAt(start, end, key + closer, start + 1)
}

const isBetweenPair = (code: string, position: number) => PAIRS[code[position - 1]] === code[position]

/** Backspace inside an empty pair takes both characters. */
export const deletePair = (code: string, start: number, end: number): TextEdit | null =>
  start === end && start > 0 && isBetweenPair(code, start) ? caretAt(start - 1, start + 1, '', start - 1) : null

/** A new line keeps the indent, goes deeper after an opening bracket and pushes its closer further down. */
export function newLine(code: string, start: number, end: number): TextEdit {
  const before = code.slice(0, start)
  const line = before.slice(before.lastIndexOf('\n') + 1)
  const indent = /^\s*/.exec(line)?.[0] ?? ''
  const isOpened = /[{[(]\s*$/.test(line)
  const inner = `\n${indent}${isOpened ? INDENT : ''}`
  const tail = isOpened && start === end && isBetweenPair(code, start) ? `\n${indent}` : ''
  return caretAt(start, end, inner + tail, start + inner.length)
}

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
