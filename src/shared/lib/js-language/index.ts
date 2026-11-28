/** Editing JavaScript: highlighting, key handling, and TypeScript's completion, hover and type errors. */
export { deletePair, newLine, shiftLines, toggleComment, typePair } from './editing'
export type { TextEdit } from './editing'
export { toScriptSetup } from './exportSfc'
export { highlightJs, JsPartKind, markRanges } from './highlight'
export { createTypeClient } from './language/client'
export type { TypeClient } from './language/client'
export { CompletionKind } from './language/protocol'
export type { CompletionItem, Description, TypeProblem } from './language/protocol'
