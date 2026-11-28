/** Messages between the page and the sandbox. `runner.worker.js` writes the same strings. */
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

export interface VariableState {
  name: string
  kind: VariableKind
  /** The value right after the declaration. */
  initial: string
  /** The value once the code has run. */
  text: string
}

export enum WatcherKind {
  Watch = 'watch',
  Effect = 'watchEffect',
}

export interface WatcherCall {
  /** Old and new value; empty for `watchEffect`, which is given neither. */
  from: string
  to: string
  logs: string[]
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
}
