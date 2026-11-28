/** Preview of a project with code, as the editor sees it: it sends what the person does and receives the page. */
import { computed, onScopeDispose, ref, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import { createWorkerChannel } from '../../../../../../../shared/lib/js-sandbox'
import type { EventName } from '../../enums'
import { applyPrefabProps } from '../../prefabProps'
import { walkNodes } from '../../treeUtils'
import type { Page, Prefab, Project, UiNode } from '../../types'
import { isScriptProject } from '../logicMode'
import { buildProgram } from './program'
import {
  HostMessage,
  WorkerMessage,
  type MockSource,
  type RenderPayload,
  type RuntimeProblem,
  type Memory,
} from './protocol'
import elementsSource from './runtime/elements.js?raw'
import mainSource from './runtime/main.js?raw'
import memorySource from './runtime/memory.js?raw'
import problemsSource from './runtime/problems.js?raw'
import valuesSource from './runtime/values.js?raw'

interface ScriptPreviewSources {
  project: Ref<Project>
  activePage: ComputedRef<Page>
  editingPrefab: ComputedRef<Prefab | null>
  isPreviewMode: Ref<boolean>
}

/** The worker gets the message names from here, so they are written in one place. */
const RUNTIME = [
  `const HostMessage = ${JSON.stringify(HostMessage)}`,
  `const WorkerMessage = ${JSON.stringify(WorkerMessage)}`,
  valuesSource,
  memorySource,
  problemsSource,
  elementsSource,
  mainSource,
].join('\n')

const NOTHING: RenderPayload = { tree: null, pageId: '', variables: [], state: {}, memory: {}, problems: [], logs: [] }

export function useScriptPreview({ project, activePage, editingPrefab, isPreviewMode }: ScriptPreviewSources) {
  const isScript = computed(() => isScriptProject(project.value))
  const output = shallowRef<RenderPayload>(NOTHING)
  /** Why the code is not running at all. */
  const failure = ref('')
  const buildProblems = shallowRef<RuntimeProblem[]>([])
  const message = ref<{ text: string; serial: number } | null>(null)
  /** The elements of the program that is running, by id. */
  const elements = shallowRef(new Map<string, UiNode>())
  const forms = new Map<string, () => void>()
  let startPageId = ''
  const run = ref(0)

  const channel = createWorkerChannel(RUNTIME, {
    onMessage: data => {
      if (data.type === WorkerMessage.Render) output.value = data as unknown as RenderPayload
      else if (data.type === WorkerMessage.Notify)
        message.value = { text: String(data.message), serial: (message.value?.serial ?? 0) + 1 }
      else if (data.type === WorkerMessage.ResetForm) forms.get(String(data.key))?.()
    },
    onFailure: reason => (failure.value = reason),
  })

  /** What is run: the project, or only the saved component being edited. */
  const sources = () => {
    const prefab = editingPrefab.value
    const { script = '', pages, layout } = project.value
    if (!prefab) return { globalScript: script, pages, layout }
    const root = applyPrefabProps(prefab.node, prefab.props ?? [])
    return { globalScript: script, pages: [{ id: prefab.prefabId, name: prefab.name, path: '/', root }], layout: null }
  }

  const mocks = (): Record<string, MockSource> =>
    Object.fromEntries(
      Object.entries(project.value.sources ?? {}).map(([name, { url, delayMs }]) => [
        url,
        { data: JSON.parse(JSON.stringify(project.value.state[name] ?? null)), delayMs },
      ]),
    )

  /** Runs the code from the start; `from` is the page it opens on and the data it takes over. */
  const launch = (from: { pageId: string; carried?: Memory }) => {
    const program = sources()
    const { code, problems } = buildProgram(program)
    const roots = [...program.pages.map(page => page.root), ...(program.layout ? [program.layout] : [])]
    elements.value = new Map(roots.flatMap(root => [...walkNodes(root)].map(node => [node.id, node] as const)))
    buildProblems.value = problems
    output.value = NOTHING
    failure.value = ''
    message.value = null
    run.value++
    const pageId = program.pages.some(page => page.id === from.pageId) ? from.pageId : program.pages[0].id
    return channel.restart({ type: HostMessage.Start, code, pageId, sources: mocks(), carried: from.carried })
  }
  /** Back to how the preview began, with nothing left of what was done. */
  const restart = () => launch({ pageId: startPageId })
  /** Runs changed code where the person is, keeping the data whose starting value did not change. */
  const refresh = () => launch({ pageId: output.value.pageId || startPageId, carried: output.value.memory })
  /** A preview starts on the page being edited. */
  const start = () => {
    startPageId = activePage.value.id
    return restart()
  }

  /** Resolves once the run that started last has drawn its page. */
  let ready: Promise<void> = Promise.resolve()
  const begin = () => (ready = start())
  // At once, so whoever switched Preview on can wait for this very run instead of starting another.
  watch(
    isPreviewMode,
    on => {
      if (!isScript.value) return
      if (on) begin()
      else channel.stop()
    },
    { flush: 'sync' },
  )
  /** Switches Preview on, or starts it over when it is on already. */
  const open = () => {
    if (isPreviewMode.value) return begin()
    isPreviewMode.value = true
    return ready
  }
  onScopeDispose(() => channel.dispose())

  return {
    isScript,
    run,
    open,
    restart,
    refresh,
    elements,
    message,
    failure,
    tree: computed(() => output.value.tree),
    pageId: computed(() => output.value.pageId),
    variables: computed(() => output.value.variables),
    state: computed(() => output.value.state),
    problems: computed(() => [...buildProblems.value, ...output.value.problems]),
    logs: computed(() => output.value.logs),
    dispatch: (key: string, event: EventName, args?: Record<string, unknown>) =>
      channel.send({ type: HostMessage.Event, key, event, args }),
    write: (key: string, value: unknown) => channel.send({ type: HostMessage.Model, key, value }),
    navigate: (pageId: string) => channel.send({ type: HostMessage.Navigate, pageId }),
    /** A form shown by the preview says how it is reset; the returned function forgets it. */
    registerForm: (key: string, reset: () => void) => {
      forms.set(key, reset)
      return () => forms.delete(key)
    },
  }
}
