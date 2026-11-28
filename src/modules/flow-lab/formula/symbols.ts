/** What a name stands for, as far as the formula language cares. */
export enum SymbolKind {
  Data = 'data',
  Constant = 'constant',
}

export interface FormulaSymbol {
  name: string
  kind: SymbolKind
  /** The current value, used to suggest what comes after a dot. */
  value: unknown
}
