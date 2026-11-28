import { BindingKind, declarationsOf, guardStatements } from '../../../../../../../../shared/lib/js-analysis'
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

const KEPT_KINDS: ReadonlySet<BindingKind> = new Set([BindingKind.Ref, BindingKind.Reactive])

/**
 * A script as it stands in the program: marked so an error can be traced to its line, every statement guarded, its
 * data handed to the memory as it is declared. The lines stay the lines of the script.
 */
export function scriptSection(script: string, nodeId: string, scriptKey: string, scopeId: string): string {
  const data = new Set(declarationsOf(script).flatMap(({ name, kind }) => (KEPT_KINDS.has(kind) ? [name] : [])))
  const keep = (names: string[]) => {
    const found = names.filter(name => data.has(name))
    return found.length ? `;__keep(${scopeId}, { ${found.join(', ')} })` : ''
  }
  const body = guardStatements(script, `__reportFrom(${json(nodeId)}, ${json(scriptKey)})`, keep)
  return `\n//#script ${scriptKey} ${nodeId}\n${body}\n//#end\n;__settle(${scopeId})\n`
}

export const scopeOf = (names: string[]) => `__scope({ ${names.join(', ')} })`

/** A number of its own for every name the program needs. */
export const nextName = (context: ProgramContext, prefix: string) => `__${prefix}${context.serial.next++}`

/** `body` with the names of every layer in reach. */
export const within = (context: ProgramContext, body: string) =>
  context.layers.reduceRight((inner, layer) => `with (${layer}) { ${inner} }`, body)
