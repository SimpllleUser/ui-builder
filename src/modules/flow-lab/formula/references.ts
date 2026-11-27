import { NodeKind, type FormulaNode, type ReferenceNode } from './types'

/** Every piece of data a formula reads, taken from its tree. */
export function collectReferences(node: FormulaNode): ReferenceNode[] {
  switch (node.kind) {
    case NodeKind.Literal:
      return []
    case NodeKind.Reference:
      return [node]
    case NodeKind.Negate:
      return collectReferences(node.argument)
    case NodeKind.Binary:
      return [...collectReferences(node.left), ...collectReferences(node.right)]
    case NodeKind.Call:
      return node.args.flatMap(collectReferences)
  }
}

/** Whether a write to one path changes what is read at the other: one leads to the other. */
export const pathsOverlap = (first: string[], second: string[]) =>
  first.slice(0, second.length).every((part, index) => part === second[index])
