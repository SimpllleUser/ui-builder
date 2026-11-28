export enum CompletionKind {
  Method = 'method',
  Property = 'property',
  Variable = 'variable',
  Function = 'function',
  Keyword = 'keyword',
  Type = 'type',
}

export interface CompletionItem {
  kind: CompletionKind
  label: string
  insert: string
  /** The part of the code the item replaces. */
  from: number
  to: number
}

export enum QueryKind {
  Complete = 'complete',
  /** The type and documentation of one item. */
  Describe = 'describe',
  /** Type errors of the whole code. */
  Check = 'check',
}

export interface CompleteQuery {
  kind: QueryKind.Complete
  code: string
  position: number
}

export interface DescribeQuery {
  kind: QueryKind.Describe
  code: string
  position: number
  label: string
}

export interface CheckQuery {
  kind: QueryKind.Check
  code: string
}

export type TypeQuery = CompleteQuery | DescribeQuery | CheckQuery

export interface TypeProblem {
  from: number
  to: number
  message: string
}

export interface Description {
  signature: string
  documentation: string
}

export interface TypeRequest {
  id: number
  query: TypeQuery
}

export interface TypeResponse {
  id: number
  result: CompletionItem[] | TypeProblem[] | Description | null
}
