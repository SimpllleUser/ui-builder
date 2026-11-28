import type { HelperName } from '../../../expressionToJs'
import type { RuntimeProblem } from '../protocol'

/** What the code being written can reach, and what is collected along the way. */
export interface ProgramContext {
  /** Names of the objects of the `with` layers around the code being written, outermost first. */
  layers: string[]
  /** Holders of the repeat names around, which component scripts read live. */
  holders: string[]
  /** Expression for the key of the surrounding copy. */
  key: string
  /** Expression for the key of the surrounding form, or null. */
  formKey: string | null
  helpers: Set<HelperName>
  problems: RuntimeProblem[]
  serial: { next: number }
}

export const json = (value: unknown) => JSON.stringify(value)

export const scopeOf = (names: string[]) => `__scope({ ${names.join(', ')} })`

/** A number of its own for every name the program needs. */
export const nextName = (context: ProgramContext, prefix: string) => `__${prefix}${context.serial.next++}`

/** `body` with the names of every layer in reach. */
export const within = (context: ProgramContext, body: string) =>
  context.layers.reduceRight((inner, layer) => `with (${layer}) { ${inner} }`, body)
