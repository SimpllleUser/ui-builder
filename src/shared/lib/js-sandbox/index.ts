/** Runs JavaScript with Vue's reactivity away from the page, and reports what every line produced. */
export { instrument } from './instrument'
export type { CodeProblem, Instrumented, Mocks } from './instrument'
export { RecordKind, VariableKind, WatcherKind } from './protocol'
export type { RunOutput, RunRecord, TimelineStep, ValueNode, VariableState, WatcherState } from './protocol'
export { createSandbox } from './sandbox'
export { VUE_API } from '../js-analysis'
export { createWorkerChannel } from './channel'
export type { ChannelHandlers } from './channel'
