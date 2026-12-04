import { computed, type Ref } from 'vue'
import { RecordKind, type CodeProblem, type RunOutput, type RunRecord } from '../../../../../shared/lib/js-sandbox'

/** How many results of one line are shown beside it: a loop produces many. */
const SHOWN_PER_LINE = 5

export interface LineNote {
  text: string
  kind?: RecordKind
}

/** What stands beside each line of the code, and the errors of the run. */
export function useLineNotes(code: Ref<string>, output: Ref<RunOutput>, problem: Ref<CodeProblem | null>) {
  const problems = computed<RunRecord[]>(() => {
    const failures = output.value.records.filter(record => record.kind === RecordKind.Error)
    return problem.value ? [{ kind: RecordKind.Error, ...problem.value, text: problem.value.message }] : failures
  })

  const notes = computed<LineNote[]>(() => {
    const byLine = new Map<number, RunRecord[]>()
    // While the code cannot be run, errors of the last run no longer belong to these lines.
    const records = problem.value
      ? [...output.value.records.filter(record => record.kind !== RecordKind.Error), ...problems.value]
      : output.value.records
    for (const record of records) byLine.set(record.line, [...(byLine.get(record.line) ?? []), record])
    return code.value.split('\n').map((_, index) => {
      const found = byLine.get(index + 1)
      if (!found) return { text: '' }
      const failure = found.find(record => record.kind === RecordKind.Error)
      if (failure) return { text: failure.text, kind: failure.kind }
      const shown = found.slice(-SHOWN_PER_LINE).map(record => record.text)
      const hidden = found.length - shown.length
      const { kind } = found[found.length - 1]
      return { text: `${hidden ? `…ще ${hidden}, ` : ''}${shown.join(', ')}`, kind }
    })
  })

  return { notes, problems }
}
