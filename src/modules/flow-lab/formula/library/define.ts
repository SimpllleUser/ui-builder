import type { FormulaFunction, FunctionArgument, FunctionGroup } from '../functions'

const OPTIONAL = '?'
const REPEATED = '…'

/** `value?` is optional, `value…` may repeat, `value?…` may also be absent. */
function toArgument(spec: string): FunctionArgument {
  return {
    name: spec.replace(OPTIONAL, '').replace(REPEATED, ''),
    isOptional: spec.includes(OPTIONAL),
    isRepeated: spec.includes(REPEATED),
  }
}

type Definition = Pick<FormulaFunction, 'name' | 'description' | 'run'> & { args: string[] }

/** Functions of one group; the signature is written from the arguments so the two cannot disagree. */
export const defineGroup = (group: FunctionGroup, definitions: Definition[]): FormulaFunction[] =>
  definitions.map(({ args, ...definition }) => ({
    ...definition,
    group,
    signature: `${definition.name}(${args.join(', ')})`,
    args: args.map(toArgument),
  }))

type Values = unknown[]

/** For the usual function, which needs all of its arguments worked out. */
export const eager =
  (run: (...values: Values) => unknown): FormulaFunction['run'] =>
  args =>
    run(...args.map(argument => argument()))
