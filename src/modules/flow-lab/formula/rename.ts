import { tokenize } from './tokenizer'
import { TokenKind } from './types'

/** Renames the first part of a path: `cart.items` follows a rename of `cart`. */
export function renamePathRoot(path: string, from: string, to: string): string {
  const [root, ...rest] = path.split('.')
  return root === from ? [to, ...rest].join('.') : path
}

/** Renames a name wherever a formula refers to it. Text in quotes, functions and spacing stay as written. */
export function renameReferences(formula: string, from: string, to: string): string {
  const references = tokenize(formula).filter(token => token.kind === TokenKind.Reference)
  // From the end, so earlier positions are still right.
  return references.reduceRight(
    (text, { start, end, text: path }) => text.slice(0, start) + renamePathRoot(path, from, to) + text.slice(end),
    formula,
  )
}
