/** Messages between the editor and the worker that runs a project's code. The worker is given both enums. */
export enum HostMessage {
  Start = 'start',
  Event = 'event',
  Model = 'model',
  Navigate = 'navigate',
  /** Says which variable is pointed at, or that none is. */
  Watch = 'watch',
}

export enum WorkerMessage {
  Render = 'render',
  Notify = 'notify',
  ResetForm = 'resetForm',
  /** The keys of the elements that show the watched variable. */
  Readers = 'readers',
}

/** A variable to find the readers of. Without `copy` and `owner` it is a shared or page one. */
export interface WatchedVariable {
  name: string
  /** The one copy of an element whose own variable it is. */
  copy?: string
  /** The element whose own variable it is, in all its copies. */
  owner?: string
}

/** One element as it is right now. What it is made of stays in the project, under `id`. */
export interface ResolvedNode {
  id: string
  /** Tells copies apart, and is what events are addressed to. */
  key: string
  text?: string
  /** Only the properties that hold `{{ }}`. */
  props?: Record<string, unknown>
  model?: unknown
  /** `v-show` is false. */
  isHidden?: boolean
  children: ResolvedNode[]
  slots?: Record<string, ResolvedNode[]>
  /** Slots drawn once per row, such as table cells. */
  rows?: Record<string, Array<{ item: unknown; nodes: ResolvedNode[] }>>
  /** The current page, where the shared layout shows it. */
  page?: ResolvedNode
}

/** The key of the global script; a page's script goes by the page's id and an element's by the element's. */
export const GLOBAL_SCRIPT = 'global'

export interface RuntimeProblem {
  nodeId: string
  message: string
  /** Which script it is in, and on which line, when a statement of a script failed. */
  script?: string
  line?: number
}

/** What each script's data held at the start of the run and holds now, as JSON, by scope and name. */
export type Memory = Record<string, Record<string, { initial: string; current: string }>>

/** A variable of an element's own script, in one copy of the element. */
export interface LocalValue {
  copy: string
  owner: string
  name: string
  value: string
}

export interface RenderPayload {
  memory: Memory
  locals: LocalValue[]
  tree: ResolvedNode | null
  pageId: string
  variables: Array<{ name: string; value: string }>
  /** The same variables as plain values, for agents. */
  state: Record<string, unknown>
  problems: RuntimeProblem[]
  logs: string[]
}

export interface ProgramPage {
  id: string
  path: string
}

export interface MockSource {
  data: unknown
  delayMs: number
}
