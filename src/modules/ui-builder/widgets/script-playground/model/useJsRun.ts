import { useDebounceFn } from '@vueuse/core'
import { computed, onScopeDispose, reactive, ref, shallowRef, watch, type Ref } from 'vue'
import {
  createSandbox,
  instrument,
  type CodeProblem,
  type Mocks,
  type RunOutput,
} from '../../../../../shared/lib/js-sandbox'

const TYPING_PAUSE_MS = 400
const EMPTY: RunOutput = { records: [], variables: [], watchers: [], timeline: [] }

/** The code, run again in the sandbox whenever it or a temporary value changes. */
export function useJsRun(code: Ref<string>, snippetId: Ref<number>) {
  /** Temporary values by variable name; they are not written into the code. */
  const mocks = reactive<Mocks>({})
  const output = shallowRef<RunOutput>(EMPTY)
  /** A syntax error, or why the run was stopped. */
  const problem = shallowRef<CodeProblem | null>(null)
  const mockProblems = shallowRef<Record<string, string>>({})
  const defaults = shallowRef<Record<string, string>>({})
  const isWaiting = ref(false)
  let isStopped = false

  const sandbox = createSandbox({
    onWaiting: next => (isWaiting.value = next),
    onOutput: next => (output.value = next),
    onProblem: message => {
      output.value = EMPTY
      problem.value = { line: 0, message }
    },
  })
  onScopeDispose(() => sandbox.dispose())

  const clearMocks = () => Object.keys(mocks).forEach(name => delete mocks[name])
  const setMocks = (next: Mocks) => {
    clearMocks()
    Object.assign(mocks, next)
  }

  const run = () => {
    if (isStopped) return
    const result = instrument(code.value, mocks)
    mockProblems.value = result.mockProblems
    problem.value = result.problem
    // With a syntax error the last results stay on screen while the line is being finished.
    if (result.problem) return
    // A value for a variable that is gone must not come back with a new variable of the same name.
    for (const name of Object.keys(mocks)) if (!result.names.includes(name)) delete mocks[name]
    defaults.value = result.defaults
    // The last results stay until new ones arrive, so the field being typed in is not taken away.
    isWaiting.value = false
    sandbox.run(result.code)
  }
  const runSoon = useDebounceFn(run, TYPING_PAUSE_MS)

  watch(snippetId, () => {
    clearMocks()
    output.value = EMPTY
  })
  watch([code, snippetId, () => JSON.stringify(mocks)], runSoon)
  run()

  /** Out of sight the code must not go on running: a timer in it would never end. */
  const stop = () => {
    isStopped = true
    isWaiting.value = false
    sandbox.stop()
  }
  const resume = () => {
    isStopped = false
    run()
  }

  const hasMocks = computed(() => Object.values(mocks).some(value => value.trim()))

  return {
    isWaiting,
    mocks,
    output,
    problem,
    mockProblems,
    defaults,
    run,
    stop,
    resume,
    hasMocks,
    clearMocks,
    setMocks,
  }
}
