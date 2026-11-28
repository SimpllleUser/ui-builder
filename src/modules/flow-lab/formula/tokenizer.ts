import { TokenKind, type Token } from './types'

const WORD_OPERATORS: ReadonlySet<string> = new Set(['AND', 'OR'])
const BOOLEANS: ReadonlySet<string> = new Set(['TRUE', 'FALSE'])
const FUNCTION_NAME = /^[A-Z][A-Z0-9_]*$/

/** Tried in order at every position. */
const PATTERNS: Array<[TokenKind, RegExp]> = [
  [TokenKind.Number, /\d+(?:\.\d+)?/y],
  [TokenKind.Text, /"[^"]*"|'[^']*'/y],
  [TokenKind.Reference, /[A-Za-z_$][\w$]*(?:\.[\w$]*)*/y],
  [TokenKind.Operator, />=|<=|<>|[+\-*/=<>]/y],
  [TokenKind.Open, /\(/y],
  [TokenKind.Close, /\)/y],
  [TokenKind.Comma, /,/y],
]

const SPACE = /\s+/y

const matchAt = (pattern: RegExp, text: string, position: number): string | null => {
  pattern.lastIndex = position
  return pattern.exec(text)?.[0] ?? null
}

function wordKind(word: string, followedByParen: boolean): TokenKind {
  if (WORD_OPERATORS.has(word)) return TokenKind.Operator
  if (BOOLEANS.has(word)) return TokenKind.Boolean
  return followedByParen && FUNCTION_NAME.test(word) ? TokenKind.Function : TokenKind.Reference
}

function readToken(text: string, start: number): Token {
  for (const [kind, pattern] of PATTERNS) {
    const found = matchAt(pattern, text, start)
    if (found === null) continue
    const end = start + found.length
    const isWord = kind === TokenKind.Reference
    return { kind: isWord ? wordKind(found, /^\s*\(/.test(text.slice(end))) : kind, text: found, start, end }
  }
  return { kind: TokenKind.Unknown, text: text[start], start, end: start + 1 }
}

/** Never throws: what cannot be read becomes an `Unknown` token, so half-typed text can still be drawn. */
export function tokenize(text: string, from = 0): Token[] {
  const tokens: Token[] = []
  let position = from
  while (position < text.length) {
    const space = matchAt(SPACE, text, position)
    if (space !== null) {
      position += space.length
      continue
    }
    const token = readToken(text, position)
    tokens.push(token)
    position = token.end
  }
  return tokens
}
