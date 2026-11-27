import type { FormulaFunction, FunctionRegistry } from './functions'
import { tokenize } from './tokenizer'
import {
  FORBIDDEN_NAMES,
  FormulaError,
  NodeKind,
  Operator,
  TokenKind,
  type CallNode,
  type FormulaNode,
  type Token,
} from './types'

/** From the loosest binding to the tightest. */
const PRECEDENCE: Operator[][] = [
  [Operator.Or],
  [Operator.And],
  [Operator.Equal, Operator.NotEqual, Operator.Greater, Operator.GreaterOrEqual, Operator.Less, Operator.LessOrEqual],
  [Operator.Add, Operator.Subtract],
  [Operator.Multiply, Operator.Divide],
]

const PREFIX = /^\s*=/

function arityError(definition: FormulaFunction, count: number): boolean {
  const required = definition.args.filter(argument => !argument.isOptional).length
  const isOpen = definition.args.some(argument => argument.isRepeated)
  return count < required || (!isOpen && count > definition.args.length)
}

/** Turns `= a + SUM(b)` into a tree. Throws `FormulaError`. Nothing is ever evaluated as JavaScript. */
export function parseFormula(text: string, registry: FunctionRegistry): FormulaNode {
  const prefix = PREFIX.exec(text)
  if (!prefix) throw new FormulaError('Формула має починатися з «=».', 0, 1)
  const tokens = tokenize(text, prefix[0].length)
  let index = 0

  const peek = (): Token | undefined => tokens[index]
  const fail = (message: string, token = peek()) =>
    new FormulaError(message, token?.start ?? text.length, token?.end ?? text.length + 1)
  const expect = (kind: TokenKind, message: string): Token => {
    const token = peek()
    if (token?.kind !== kind) throw fail(message)
    index++
    return token
  }

  const parseLevel = (level: number): FormulaNode => {
    if (level === PRECEDENCE.length) return parseUnary()
    let left = parseLevel(level + 1)
    for (;;) {
      const token = peek()
      const operator = PRECEDENCE[level].find(item => token?.kind === TokenKind.Operator && token.text === item)
      if (!operator) return left
      index++
      const right = parseLevel(level + 1)
      left = { kind: NodeKind.Binary, operator, left, right, start: left.start, end: right.end }
    }
  }

  const parseUnary = (): FormulaNode => {
    const token = peek()
    if (token?.text !== Operator.Subtract) return parsePrimary()
    index++
    const argument = parseUnary()
    return { kind: NodeKind.Negate, argument, start: token.start, end: argument.end }
  }

  const parsePrimary = (): FormulaNode => {
    const token = peek()
    if (!token) throw fail('Формула не завершена.')
    index++
    const { start, end } = token
    switch (token.kind) {
      case TokenKind.Number:
        return { kind: NodeKind.Literal, value: Number(token.text), start, end }
      case TokenKind.Text:
        return { kind: NodeKind.Literal, value: token.text.slice(1, -1), start, end }
      case TokenKind.Boolean:
        return { kind: NodeKind.Literal, value: token.text === 'TRUE', start, end }
      case TokenKind.Reference:
        return parseReference(token)
      case TokenKind.Function:
        return parseCall(token)
      case TokenKind.Open: {
        const inner = parseLevel(0)
        expect(TokenKind.Close, 'Бракує «)».')
        return inner
      }
      default:
        throw fail(`Тут не очікується «${token.text}».`, token)
    }
  }

  const parseReference = (token: Token): FormulaNode => {
    const path = token.text.split('.')
    if (path.some(part => !part)) throw fail('Після крапки потрібна назва.', token)
    const forbidden = path.find(part => FORBIDDEN_NAMES.has(part))
    if (forbidden) throw fail(`Назва «${forbidden}» заборонена.`, token)
    if (peek()?.kind === TokenKind.Open) throw fail(`Функції «${token.text}» немає.`, token)
    return { kind: NodeKind.Reference, path, start: token.start, end: token.end }
  }

  const parseCall = (token: Token): CallNode => {
    const definition = registry.get(token.text)
    if (!definition) throw fail(`Функції «${token.text}» немає.`, token)
    expect(TokenKind.Open, 'Бракує «(».')
    const args: FormulaNode[] = []
    while (peek() && peek()?.kind !== TokenKind.Close) {
      args.push(parseLevel(0))
      if (peek()?.kind !== TokenKind.Comma) break
      index++
    }
    const close = expect(TokenKind.Close, 'Бракує «)».')
    if (arityError(definition, args.length)) throw fail(`Очікується ${definition.signature}.`, token)
    return { kind: NodeKind.Call, name: token.text, args, start: token.start, end: close.end }
  }

  const tree = parseLevel(0)
  const rest = peek()
  if (rest) throw fail(`Зайве «${rest.text}».`, rest)
  return tree
}
