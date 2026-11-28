import type { FunctionRegistry } from './functions'
import { SymbolKind, type FormulaSymbol } from './symbols'
import { tokenize } from './tokenizer'
import { FORBIDDEN_NAMES, TokenKind } from './types'

export enum SuggestionKind {
  Function = 'function',
  Data = 'data',
  Constant = 'constant',
}

export interface Suggestion {
  kind: SuggestionKind
  label: string
  /** What replaces the token under the cursor. */
  insert: string
  detail?: string
  description?: string
}

export interface Completion {
  from: number
  to: number
  suggestions: Suggestion[]
}

const WORD_BEFORE = /[A-Za-z_$][\w$.]*$/
const WORD_AFTER = /^[\w$]*/
/** After these a new value may start, so everything is offered. */
const EXPECTS_VALUE: ReadonlySet<TokenKind> = new Set([TokenKind.Operator, TokenKind.Open, TokenKind.Comma])

const startsWith = (label: string, prefix: string) => label.toLowerCase().startsWith(prefix.toLowerCase())

const symbolSuggestion = (symbol: FormulaSymbol): Suggestion => ({
  kind: symbol.kind === SymbolKind.Constant ? SuggestionKind.Constant : SuggestionKind.Data,
  label: symbol.name,
  insert: symbol.name,
})

/** The keys one level below `path`, as suggestions. */
function childSuggestions(path: string[], symbols: FormulaSymbol[]): Suggestion[] {
  const [root, ...rest] = path
  const symbol = symbols.find(item => item.name === root)
  if (!symbol) return []
  let value = symbol.value
  for (const part of rest) {
    if (value === null || typeof value !== 'object' || !Object.hasOwn(value, part)) return []
    value = (value as Record<string, unknown>)[part]
  }
  if (value === null || typeof value !== 'object') return []
  return Object.keys(value)
    .filter(key => !FORBIDDEN_NAMES.has(key))
    .map(key => ({ ...symbolSuggestion(symbol), label: [...path, key].join('.'), insert: [...path, key].join('.') }))
}

function allSuggestions(symbols: FormulaSymbol[], registry: FunctionRegistry): Suggestion[] {
  const functions = [...registry.values()].map(item => ({
    kind: SuggestionKind.Function,
    label: item.name,
    insert: `${item.name}(`,
    detail: item.signature,
    description: item.description,
  }))
  // Data first: there are many functions, and the list is one line.
  return [...symbols.map(symbolSuggestion), ...functions]
}

const isInsideText = (before: string) => tokenize(before).some(token => token.text === '"' || token.text === "'")

/** What can be typed at the cursor. */
export function completeFormula(
  text: string,
  cursor: number,
  symbols: FormulaSymbol[],
  registry: FunctionRegistry,
): Completion {
  const before = text.slice(0, cursor)
  const word = WORD_BEFORE.exec(before)?.[0] ?? ''
  const to = cursor + (WORD_AFTER.exec(text.slice(cursor))?.[0].length ?? 0)
  const completion = { from: cursor - word.length, to, suggestions: [] as Suggestion[] }
  if (isInsideText(before)) return completion

  if (!word) {
    const previous = tokenize(before).pop()
    if (previous && EXPECTS_VALUE.has(previous.kind)) completion.suggestions = allSuggestions(symbols, registry)
    return completion
  }
  const dot = word.lastIndexOf('.')
  const candidates =
    dot < 0 ? allSuggestions(symbols, registry) : childSuggestions(word.slice(0, dot).split('.'), symbols)
  // A name already written in full is not offered again, so Enter can save.
  completion.suggestions = candidates.filter(item => startsWith(item.label, word) && item.label !== word)
  return completion
}
