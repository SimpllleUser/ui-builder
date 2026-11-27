import type { FunctionRegistry } from './functions'
import { requireNumber } from './library/values'
import { FORBIDDEN_NAMES, NodeKind, Operator, type BinaryNode, type FormulaNode } from './types'

export type Scope = Record<string, unknown>

/** Reads own properties only, so nothing outside the scope can be reached. */
export function readPath(scope: Scope, path: string[]): unknown {
  let value: unknown = scope
  for (const part of path) {
    if (FORBIDDEN_NAMES.has(part) || value === null || typeof value !== 'object' || !Object.hasOwn(value, part))
      throw new Error(`Немає значення «${path.join('.')}».`)
    value = (value as Scope)[part]
  }
  return value
}

function comparable(left: unknown, right: unknown): [number, number] | [string, string] {
  if (typeof left === 'string' && typeof right === 'string') return [left, right]
  return [requireNumber(left), requireNumber(right)]
}

function divide(left: unknown, right: unknown): number {
  if (requireNumber(right) === 0) throw new Error('Ділення на нуль.')
  return requireNumber(left) / requireNumber(right)
}

type BinaryRun = (left: () => unknown, right: () => unknown) => unknown

const compare =
  (check: (order: number) => boolean): BinaryRun =>
  (left, right) => {
    const [a, b] = comparable(left(), right())
    return check(a < b ? -1 : a > b ? 1 : 0)
  }

const BINARY: Record<Operator, BinaryRun> = {
  [Operator.Or]: (left, right) => Boolean(left()) || Boolean(right()),
  [Operator.And]: (left, right) => Boolean(left()) && Boolean(right()),
  [Operator.Equal]: (left, right) => left() === right(),
  [Operator.NotEqual]: (left, right) => left() !== right(),
  [Operator.Greater]: compare(order => order > 0),
  [Operator.GreaterOrEqual]: compare(order => order >= 0),
  [Operator.Less]: compare(order => order < 0),
  [Operator.LessOrEqual]: compare(order => order <= 0),
  [Operator.Add]: (left, right) => requireNumber(left()) + requireNumber(right()),
  [Operator.Subtract]: (left, right) => requireNumber(left()) - requireNumber(right()),
  [Operator.Multiply]: (left, right) => requireNumber(left()) * requireNumber(right()),
  [Operator.Divide]: (left, right) => divide(left(), right()),
}

export function evaluate(node: FormulaNode, scope: Scope, registry: FunctionRegistry): unknown {
  const visit = (child: FormulaNode) => () => evaluate(child, scope, registry)
  switch (node.kind) {
    case NodeKind.Literal:
      return node.value
    case NodeKind.Reference:
      return readPath(scope, node.path)
    case NodeKind.Negate:
      return -requireNumber(visit(node.argument)())
    case NodeKind.Binary:
      return evaluateBinary(node, visit)
    case NodeKind.Call: {
      const definition = registry.get(node.name)
      if (!definition) throw new Error(`Функції «${node.name}» немає.`)
      return definition.run(node.args.map(visit))
    }
  }
}

const evaluateBinary = (node: BinaryNode, visit: (child: FormulaNode) => () => unknown) =>
  BINARY[node.operator](visit(node.left), visit(node.right))
