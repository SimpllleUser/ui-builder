export enum TokenKind {
  Number = 'number',
  Text = 'text',
  Boolean = 'boolean',
  Reference = 'reference',
  Function = 'function',
  Operator = 'operator',
  Open = 'open',
  Close = 'close',
  Comma = 'comma',
  Unknown = 'unknown',
}

export interface Token {
  kind: TokenKind
  text: string
  start: number
  end: number
}

export enum Operator {
  Or = 'OR',
  And = 'AND',
  Equal = '=',
  NotEqual = '<>',
  Greater = '>',
  GreaterOrEqual = '>=',
  Less = '<',
  LessOrEqual = '<=',
  Add = '+',
  Subtract = '-',
  Multiply = '*',
  Divide = '/',
}

export enum NodeKind {
  Literal = 'literal',
  Reference = 'reference',
  Negate = 'negate',
  Binary = 'binary',
  Call = 'call',
}

interface Range {
  start: number
  end: number
}

export interface LiteralNode extends Range {
  kind: NodeKind.Literal
  value: number | string | boolean
}
export interface ReferenceNode extends Range {
  kind: NodeKind.Reference
  path: string[]
}
export interface NegateNode extends Range {
  kind: NodeKind.Negate
  argument: FormulaNode
}
export interface BinaryNode extends Range {
  kind: NodeKind.Binary
  operator: Operator
  left: FormulaNode
  right: FormulaNode
}
export interface CallNode extends Range {
  kind: NodeKind.Call
  name: string
  args: FormulaNode[]
}

export type FormulaNode = LiteralNode | ReferenceNode | NegateNode | BinaryNode | CallNode

/** An error that knows which part of the text caused it, so the editor can underline it. */
export class FormulaError extends Error {
  constructor(
    message: string,
    readonly start = 0,
    readonly end = Number.MAX_SAFE_INTEGER,
  ) {
    super(message)
  }
}

/** Names that would reach the prototype chain. No path may contain them. */
export const FORBIDDEN_NAMES: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype'])
