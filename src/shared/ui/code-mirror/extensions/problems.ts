import type { Diagnostic } from '@codemirror/lint'
import type { Text } from '@codemirror/state'
import type { TypeProblem } from '../../../lib/js-language'

/** What to underline: type problems where they are, and errors of the run over the whole line they came from. */
export function diagnosticsOf(
  doc: Text,
  typeProblems: readonly TypeProblem[],
  runErrors: ReadonlyMap<number, string>,
): Diagnostic[] {
  const types = typeProblems
    // An answer about a longer, older version of the code has no place here.
    .filter(({ to }) => to <= doc.length)
    .map(({ from, to, message }): Diagnostic => ({ from, to, message, severity: 'warning' }))
  const errors = [...runErrors]
    .filter(([line]) => line >= 1 && line <= doc.lines)
    .map(([number, message]): Diagnostic => {
      const line = doc.line(number)
      const indent = line.text.length - line.text.trimStart().length
      return { from: line.from + indent, to: line.to, message, severity: 'error' }
    })
  return [...types, ...errors].sort((a, b) => a.from - b.from)
}
