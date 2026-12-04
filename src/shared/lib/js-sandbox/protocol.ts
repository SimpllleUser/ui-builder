/** Messages between the page and the sandbox. the files in `runner/` write the same strings. */
export enum RunMessage {
  /** The frame is ready to receive code. */
  Ready = 'ready',
  Output = 'output',
  /** The code is still waiting on a promise. */
  Waiting = 'waiting',
  /** The code has run to the end. */
  Settled = 'settled',
  Timeout = 'timeout',
  /** The sandbox could not run the code at all. */
  Failed = 'failed',
}

export enum RecordKind {
  Value = 'value',
  Log = 'log',
  Error = 'error',
}

export interface RunRecord {
  kind: RecordKind
  /** One-based line of the code, 0 when it is not known. */
  line: number
  text: string
}

export enum VariableKind {
  Ref = 'ref',
  Reactive = 'reactive',
  Computed = 'computed',
  Plain = 'plain',
  Function = 'function',
}

export interface ValueNode {
  key: string
  text: string
  children: ValueNode[]
}

export interface VariableState {
  name: string
  kind: VariableKind
  /** The value right after the declaration. */
  initial: string
  /** The value once the code has run. */
  text: string
  /** For a computed, what it read the last time it was worked out. */
  dependsOn: string[]
  /** The parts of an object or a list; empty for a simple value. */
  children: ValueNode[]
}

export enum WatcherKind {
  Watch = 'watch',
  Effect = 'watchEffect',
}

export interface Trigger {
  path: string
  line: number
}

export interface Change {
  /** The variable, and the exact place inside it. */
  name: string
  path: string
  from: string
  to: string
  isComputed: boolean
  /** For a computed, which of what it reads changed in the same step. */
  because: string[]
}

export interface TimelineStep {
  line: number
  changes: Change[]
}

export interface WatcherCall {
  /** Old and new value; empty for `watchEffect`, which is given neither. */
  from: string
  to: string
  logs: string[]
  /** What was changed, and on which line, to cause this call. */
  triggeredBy: Trigger[]
}

export interface WatcherState {
  kind: WatcherKind
  /** The line it was set up on. */
  line: number
  /** All calls; `calls` keeps only the latest ones. */
  count: number
  calls: WatcherCall[]
}

export interface RunOutput {
  records: RunRecord[]
  variables: VariableState[]
  watchers: WatcherState[]
  timeline: TimelineStep[]
}
