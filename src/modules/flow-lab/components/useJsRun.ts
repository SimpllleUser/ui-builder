import { useDebounceFn } from '@vueuse/core'
import { computed, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import { createSandbox, instrument, SAMPLE_CODE, type CodeProblem, type RunOutput } from '../js'

const STORAGE_KEY = 'flow-lab:js'
const TYPING_PAUSE_MS = 400

function loadCode(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? SAMPLE_CODE
  } catch {
    return SAMPLE_CODE
  }
}

function saveCode(code: string) {
  try {
    localStorage.setItem(STORAGE_KEY, code)
  } catch {
    // Without storage the code just does not survive a reload.
  }
}

const EMPTY: RunOutput = { records: [], variables: [], watchers: [] }

/** The code of the Code tab, run again in the sandbox whenever it or a temporary value changes. */
export function useJsRun() {
  const code = ref(loadCode())
  /** Temporary values by variable name; never saved and never written into the code. */
  const mocks = reactive<Record<string, string>>({})
  const output = shallowRef<RunOutput>(EMPTY)
  /** A syntax error, or why the run was stopped. */
  const problem = shallowRef<CodeProblem | null>(null)
  const mockProblems = shallowRef<Record<string, string>>({})
  const defaults = shallowRef<Record<string, string>>({})

  const isWaiting = ref(false)

  const sandbox = createSandbox({
    onWaiting: next => (isWaiting.value = next),
    onOutput: next => (output.value = next),
    onProblem: message => {
      output.value = EMPTY
      problem.value = { line: 0, message }
    },
  })
  onScopeDispose(() => sandbox.dispose())

  const run = () => {
    const result = instrument(code.value, mocks)
    mockProblems.value = result.mockProblems
    problem.value = result.problem
    // With a syntax error the last results stay on screen while the line is being finished.
    if (result.problem) return
    defaults.value = result.defaults
    // The last results stay until new ones arrive, so the field being typed in is not taken away.
    isWaiting.value = false
    sandbox.run(result.code)
  }
  const runSoon = useDebounceFn(run, TYPING_PAUSE_MS)

  watch(code, saveCode)
  watch([code, () => JSON.stringify(mocks)], runSoon)
  run()

  const hasMocks = computed(() => Object.values(mocks).some(value => value.trim()))
  const clearMocks = () => Object.keys(mocks).forEach(name => delete mocks[name])
  const loadSample = () => {
    clearMocks()
    code.value = SAMPLE_CODE
  }

  return { isWaiting, code, mocks, output, problem, mockProblems, defaults, run, hasMocks, clearMocks, loadSample }
}
