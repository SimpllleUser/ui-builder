/**
 * Rewrites the code so that it reports what every line produced. Only inserts text inside lines, never new lines, so
 * line numbers stay the same.
 */
import { parse, parseExpressionAt, type Node, type Program } from 'acorn'

export interface CodeProblem {
  line: number
  message: string
}

export interface Instrumented {
  /** Empty when there is a problem. */
  code: string
  /** Top-level variables, in the order they are declared. */
  names: string[]
  problem: CodeProblem | null
  /** Why a temporary value was not used, by variable name. */
  mockProblems: Record<string, string>
  /** What the code itself gives a variable, as written: the place a temporary value would take. */
  defaults: Record<string, string>
}

/** Temporary values, as JavaScript expressions, by the name of a top-level variable. */
export type Mocks = Record<string, string>

/** The fields of acorn's nodes that are read here; which of them exist depends on `type`. */
interface SyntaxNode extends Node {
  name: string
  value: unknown
  id: SyntaxNode
  init: SyntaxNode | null
  callee: SyntaxNode
  arguments: SyntaxNode[]
  object: SyntaxNode
  property: SyntaxNode
  computed: boolean
  argument: SyntaxNode | null
  left: SyntaxNode
  expression: SyntaxNode
  directive?: string
  kind: string
  source: SyntaxNode
  declarations: SyntaxNode[]
  properties: SyntaxNode[]
  elements: Array<SyntaxNode | null>
  body: SyntaxNode[]
}

interface Edit {
  start: number
  end: number
  text: string
  order: number
}

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'module', locations: true } as const

/** Calls whose first argument a temporary value replaces, so the variable stays reactive. */
const HOLDERS: ReadonlySet<string> = new Set(['ref', 'reactive', 'shallowRef', 'shallowReactive'])

function readProgram(source: string): Program {
  return parse(source, OPTIONS)
}

/** A reason the code cannot be run: acorn's syntax errors have the same shape. */
class CodeError extends Error {
  constructor(
    message: string,
    readonly loc: { line: number },
  ) {
    super(message)
  }
}

const hasLocation = (error: unknown): error is Error & { loc: { line: number } } =>
  error instanceof Error && 'loc' in error

function syntaxProblem(error: unknown): CodeProblem {
  if (!hasLocation(error)) throw error
  return { line: error.loc.line, message: error.message.replace(/\s*\(\d+:\d+\)$/, '') }
}

function mockProblem(text: string): string | null {
  try {
    const node = parseExpressionAt(text, 0, OPTIONS)
    return text.slice(node.end).trim() ? 'Це не один вираз.' : null
  } catch (error) {
    return syntaxProblem(error).message
  }
}

/** Names a declaration pattern creates, destructuring included. */
function namesOf(pattern: SyntaxNode | null): string[] {
  if (!pattern) return []
  switch (pattern.type) {
    case 'Identifier':
      return [pattern.name]
    case 'ObjectPattern':
      return pattern.properties.flatMap(item => namesOf((item.value as SyntaxNode | undefined) ?? item.argument))
    case 'ArrayPattern':
      return pattern.elements.flatMap(namesOf)
    case 'AssignmentPattern':
      return namesOf(pattern.left)
    case 'RestElement':
      return namesOf(pattern.argument)
    default:
      return []
  }
}

/** A target that can be read again without running anything twice. */
const isPlainPath = (node: SyntaxNode): boolean =>
  node.type === 'Identifier' ||
  node.type === 'ThisExpression' ||
  (node.type === 'MemberExpression' &&
    isPlainPath(node.object) &&
    (!node.computed || node.property.type === 'Literal' || node.property.type === 'Identifier'))

const isCall = (node: SyntaxNode) =>
  node.type === 'CallExpression' || (node.type === 'AwaitExpression' && node.argument?.type === 'CallExpression')

/** Statements whose body may be written without braces, by the field it is in. */
const BODY_FIELDS: Record<string, string[]> = {
  IfStatement: ['consequent', 'alternate'],
  ForStatement: ['body'],
  ForInStatement: ['body'],
  ForOfStatement: ['body'],
  WhileStatement: ['body'],
  DoWhileStatement: ['body'],
}

/** Calls with nothing worth showing: console reports itself, and a watcher only returns its stop function. */
const isSilentCall = (node: SyntaxNode) =>
  node.type === 'CallExpression' &&
  (node.callee.object?.name === 'console' || node.callee.name === 'watch' || node.callee.name === 'watchEffect')

class Rewriter {
  private edits: Edit[] = []
  readonly names: string[] = []
  readonly mockProblems: Record<string, string> = {}
  readonly defaults: Record<string, string> = {}

  constructor(
    private source: string,
    private mocks: Mocks,
  ) {}

  private insert(at: number, text: string) {
    this.edits.push({ start: at, end: at, text, order: this.edits.length })
  }

  private replace(node: SyntaxNode, text: string) {
    this.edits.push({ start: node.start, end: node.end, text, order: this.edits.length })
  }

  private slice(node: SyntaxNode) {
    return this.source.slice(node.start, node.end)
  }

  private wrap(node: SyntaxNode, line: number, report = '__v') {
    this.insert(node.start, `${report}(${line},(`)
    this.insert(node.end, '))')
  }

  /**
   * A name taken out of a pattern has no initializer of its own to replace, so it is assigned right after the
   * declaration. Returns those assignments; a `const` has to become `let` to allow them.
   */
  private patternMocks(node: SyntaxNode): string {
    const assignments = node.declarations
      .filter(item => item.id.type !== 'Identifier')
      .flatMap(item => namesOf(item.id))
      .flatMap(name => {
        const mock = this.mocks[name]?.trim()
        if (!mock) return []
        const problem = mockProblem(mock)
        if (problem) this.mockProblems[name] = problem
        return problem ? [] : [`;${name} = (${mock})`]
      })
    if (assignments.length && node.kind === 'const')
      this.replace({ ...node, end: node.start + node.kind.length }, 'let')
    return assignments.join('')
  }

  /** Remembers what a temporary value would replace. A computed has no such text, only a result. */
  private rememberDefault({ id, init }: SyntaxNode) {
    if (id.type !== 'Identifier' || !init) return
    const callee = init.type === 'CallExpression' ? init.callee.name : ''
    if (callee === 'computed') return
    const written = HOLDERS.has(callee) ? init.arguments[0] : init
    if (!written) return
    const oneLine = this.slice(written).replace(/\s*\n\s*/g, ' ')
    // Joining lines breaks code with a `//` comment inside; such a value is left to the result.
    if (!mockProblem(oneLine)) this.defaults[id.name] = oneLine
  }

  /** Puts the temporary value where the variable gets its value. True when it did. */
  private applyMock({ id, init }: SyntaxNode): boolean {
    const mock = id.type === 'Identifier' ? this.mocks[id.name]?.trim() : undefined
    if (!mock) return false
    const problem = mockProblem(mock)
    if (problem) {
      this.mockProblems[id.name] = problem
      return false
    }
    if (!init) {
      this.insert(id.end, ` = (${mock})`)
      return true
    }
    const callee = init.type === 'CallExpression' ? init.callee.name : ''
    const isHolder = HOLDERS.has(callee)
    if (!isHolder && callee !== 'computed') {
      this.replace(init, `(${mock})`)
      return true
    }
    const value = isHolder ? `(${mock})` : `() => (${mock})`
    const [first] = init.arguments
    if (first) this.replace(first, value)
    else this.insert(init.end - 1, value)
    return true
  }

  private declaration(node: SyntaxNode, isTopLevel: boolean) {
    const names = node.declarations.flatMap((item: SyntaxNode) => namesOf(item.id))
    for (const item of node.declarations) {
      if (isTopLevel) this.rememberDefault(item)
      const isReplaced = isTopLevel && this.applyMock(item)
      if (!isReplaced && item.init) this.nested(item)
    }
    const reports = names.map((name: string) => {
      if (!isTopLevel) return `;__v(${node.loc!.start.line},${name})`
      this.names.push(name)
      return `;__d(${JSON.stringify(name)},()=>${name});__v(${node.loc!.start.line},${name})`
    })
    const assignments = isTopLevel ? this.patternMocks(node) : ''
    // Closed with a semicolon of its own: another statement may follow on the same line.
    this.insert(node.end, `${assignments}${reports.join('')};`)
  }

  private expression(node: SyntaxNode, line: number) {
    if (isSilentCall(node)) return
    const target =
      node.type === 'UpdateExpression' ? node.argument : node.type === 'AssignmentExpression' ? node.left : null
    // `a++` gives the old value; what is interesting is what the target holds now.
    if (target && isPlainPath(target)) {
      this.insert(node.start, `__v(${line},((`)
      this.insert(node.end, `),${this.slice(target)}))`)
    } else this.wrap(node, line, isCall(node) ? '__c' : '__v')
  }

  statements(list: SyntaxNode[], isTopLevel: boolean) {
    for (const node of list) {
      // Remembers the line, so an error can be shown beside it.
      this.insert(node.start, `__at(${node.loc!.start.line});`)
      this.statement(node, isTopLevel)
    }
  }

  private statement(node: SyntaxNode, isTopLevel: boolean) {
    switch (node.type) {
      case 'ImportDeclaration':
        if (node.source.value !== 'vue') throw new CodeError('Імпортувати можна лише з "vue".', node.loc!.start)
        // Everything from vue is already in scope; the line breaks stay.
        return this.replace(node, ';' + this.slice(node).replace(/[^\n]/g, ''))
      case 'ExportNamedDeclaration':
      case 'ExportDefaultDeclaration':
      case 'ExportAllDeclaration':
        throw new CodeError('export тут не потрібен.', node.loc!.start)
      case 'BlockStatement':
        return this.statements(node.body, false)
      case 'VariableDeclaration':
        return this.declaration(node, isTopLevel)
      case 'ReturnStatement':
        return this.returned(node, node.loc!.start.line)
      case 'ExpressionStatement':
        if (node.directive) return
        this.expression(node.expression, node.loc!.start.line)
        return this.nested(node.expression)
      default:
        return this.nested(node)
    }
  }

  private returned(node: SyntaxNode, line: number) {
    if (!node.argument) return
    // The space keeps `return!x` from turning into one word.
    this.insert(node.argument.start, ' ')
    this.wrap(node.argument, line)
    this.nested(node.argument)
  }

  /** A body without braces gets them, so that it reports its values like any other statement. */
  private braced(node: SyntaxNode) {
    this.insert(node.start, '{')
    this.statements([node], false)
    // After the statement's own edits, so it closes outside of them.
    this.insert(node.end, '}')
  }

  /** Looks for statement lists inside functions, blocks and the like. */
  private nested(node: SyntaxNode) {
    const bodies = BODY_FIELDS[node.type] ?? []
    for (const [field, value] of Object.entries(node)) {
      if (node.type === 'SwitchCase' && field === 'consequent') {
        this.statements(value as SyntaxNode[], false)
        continue
      }
      for (const child of Array.isArray(value) ? value : [value]) {
        if (!child || typeof child.type !== 'string') continue
        // `else if` is part of the chain, not a body of its own.
        const isChain = field === 'alternate' && child.type === 'IfStatement'
        if (child.type === 'BlockStatement') this.statements(child.body, false)
        else if (bodies.includes(field) && !isChain) this.braced(child)
        else if (child.type === 'ReturnStatement') this.returned(child, child.loc.start.line)
        else this.nested(child)
      }
    }
  }

  result(): string {
    // From the end, so earlier positions stay valid; at one position the later edit goes in first.
    const edits = [...this.edits].sort((a, b) => b.start - a.start || b.end - a.end || b.order - a.order)
    return edits.reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), this.source)
  }
}

export function instrument(source: string, mocks: Mocks = {}): Instrumented {
  const rewriter = new Rewriter(source, mocks)
  try {
    rewriter.statements(readProgram(source).body as unknown as SyntaxNode[], true)
  } catch (error) {
    return { code: '', names: [], problem: syntaxProblem(error), mockProblems: {}, defaults: {} }
  }
  const { names, mockProblems, defaults } = rewriter
  return { code: rewriter.result(), names, problem: null, mockProblems, defaults }
}
