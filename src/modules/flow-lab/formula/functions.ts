/** Arguments arrive unevaluated, so a function such as IF only works out the branch it needs. */
export type LazyArgument = () => unknown

/** Where a function is listed in the tutorial. */
export enum FunctionGroup {
  General = 'general',
  Text = 'text',
  Number = 'number',
  List = 'list',
  Object = 'object',
}

export interface FunctionArgument {
  name: string
  isOptional?: boolean
  isRepeated?: boolean
}

export interface FormulaFunction {
  name: string
  group: FunctionGroup
  signature: string
  description: string
  args: FunctionArgument[]
  run: (args: LazyArgument[]) => unknown
}

export type FunctionRegistry = ReadonlyMap<string, FormulaFunction>

export const createRegistry = (functions: FormulaFunction[]): FunctionRegistry =>
  new Map(functions.map(item => [item.name, item]))
