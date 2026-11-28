import { SymbolKind, type FormulaSymbol } from './symbols'
import { tokenize } from './tokenizer'
import { TokenKind } from './types'

export enum SegmentKind {
  Text = 'text',
  Data = 'data',
  Constant = 'constant',
  Function = 'function',
}

export interface Segment {
  text: string
  kind: SegmentKind
  isError: boolean
}

export interface ErrorRange {
  start: number
  end: number
}

/** Cuts a formula into drawable parts that together are exactly the same text. */
export function formulaSegments(text: string, symbols: FormulaSymbol[], error?: ErrorRange): Segment[] {
  const kinds = new Map(symbols.map(symbol => [symbol.name, symbol.kind]))
  const segments: Segment[] = []
  let position = 0
  const push = (end: number, kind: SegmentKind) => {
    if (end <= position) return
    const isError = !!error && position < error.end && end > error.start
    segments.push({ text: text.slice(position, end), kind, isError })
    position = end
  }
  for (const token of tokenize(text)) {
    push(token.start, SegmentKind.Text)
    const symbol = token.kind === TokenKind.Reference ? kinds.get(token.text.split('.')[0]) : undefined
    if (token.kind === TokenKind.Function) push(token.end, SegmentKind.Function)
    else if (symbol === SymbolKind.Constant) push(token.end, SegmentKind.Constant)
    else push(token.end, symbol === SymbolKind.Data ? SegmentKind.Data : SegmentKind.Text)
  }
  push(text.length, SegmentKind.Text)
  // An error past the end ("something is missing") still needs a place to be underlined.
  if (error && error.start >= text.length) segments.push({ text: ' ', kind: SegmentKind.Text, isError: true })
  return segments
}
