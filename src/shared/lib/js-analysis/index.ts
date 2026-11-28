/** Reading JavaScript without running it: what a script declares, what an expression refers to, whether it parses. */
import { parse, parseExpressionAt, tokenizer, type Node } from 'acorn'
import { VUE_API } from './vueApi'

export { VUE_API }
export { AppHelper } from './vueApi'

export enum BindingKind {
  Ref = 'ref',
  Reactive = 'reactive',
  Computed = 'computed',
  Function = 'function',
  /** A constant or any other value. */
  Value = 'value',
}

export interface Binding {
  name: string
  kind: BindingKind
}

const OPTIONS = { ecmaVersion: 'latest', sourceType: 'module', allowAwaitOutsideFunction: true } as const
/** Statements of an event handler may return early. */
const HANDLER_OPTIONS = { ...OPTIONS, allowReturnOutsideFunction: true } as const

const CALL_KINDS: Record<string, BindingKind> = {
  ref: BindingKind.Ref,
  shallowRef: BindingKind.Ref,
  customRef: BindingKind.Ref,
  toRef: BindingKind.Ref,
  reactive: BindingKind.Reactive,
  shallowReactive: BindingKind.Reactive,
  readonly: BindingKind.Reactive,
  computed: BindingKind.Computed,
}

/** The fields of acorn's nodes that are read here. */
interface SyntaxNode extends Node {
  name: string
  id: SyntaxNode | null
  init: SyntaxNode | null
  callee: SyntaxNode
  key: SyntaxNode
  value: SyntaxNode
  argument: SyntaxNode
  left: SyntaxNode
  property: SyntaxNode
  computed: boolean
  await?: boolean
  properties: SyntaxNode[]
  elements: Array<SyntaxNode | null>
  params: SyntaxNode[]
  declarations: SyntaxNode[]
  body: SyntaxNode[]
}

const program = (code: string, options: typeof OPTIONS | typeof HANDLER_OPTIONS = OPTIONS) =>
  parse(code, options) as unknown as SyntaxNode

function namesOfPattern(pattern: SyntaxNode | null): string[] {
  if (!pattern) return []
  switch (pattern.type) {
    case 'Identifier':
      return [pattern.name]
    case 'ObjectPattern':
      return pattern.properties.flatMap(item => namesOfPattern(item.type === 'Property' ? item.value : item.argument))
    case 'ArrayPattern':
      return pattern.elements.flatMap(namesOfPattern)
    case 'AssignmentPattern':
      return namesOfPattern(pattern.left)
    case 'RestElement':
      return namesOfPattern(pattern.argument)
    default:
      return []
  }
}

function kindOf(init: SyntaxNode | null): BindingKind {
  if (!init) return BindingKind.Value
  if (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression') return BindingKind.Function
  if (init.type !== 'CallExpression') return BindingKind.Value
  return CALL_KINDS[init.callee.name] ?? BindingKind.Value
}

/** What the top level of a script declares. Nothing when it cannot be read. */
export function declarationsOf(code: string): Binding[] {
  if (syntaxProblemOfScript(code)) return []
  return program(code).body.flatMap(statement => {
    if (statement.type === 'FunctionDeclaration' || statement.type === 'ClassDeclaration')
      return [{ name: statement.id!.name, kind: BindingKind.Function }]
    if (statement.type !== 'VariableDeclaration') return []
    return statement.declarations.flatMap(({ id, init }) => {
      if (id?.type === 'Identifier') return [{ name: id.name, kind: kindOf(init) }]
      return namesOfPattern(id).map(name => ({ name, kind: BindingKind.Value }))
    })
  })
}

const isNode = (value: unknown): value is SyntaxNode =>
  typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string'

/** A field that holds a name of something rather than a use of it. */
function isLabel(parent: SyntaxNode, field: string): boolean {
  if (field === 'property') return parent.type === 'MemberExpression' && !parent.computed
  if (field === 'key') return !parent.computed
  return field === 'label'
}

function walk(node: SyntaxNode, used: Set<string>, declared: Set<string>) {
  if (node.type === 'Identifier') return void used.add(node.name)
  if (node.type === 'ImportDeclaration') return
  if (node.type === 'VariableDeclarator' || node.type === 'FunctionDeclaration')
    namesOfPattern(node.id).forEach(name => declared.add(name))
  node.params?.flatMap(namesOfPattern).forEach(name => declared.add(name))
  for (const [field, value] of Object.entries(node)) {
    for (const child of Array.isArray(value) ? value : [value])
      if (isNode(child) && !isLabel(node, field)) walk(child, used, declared)
  }
}

/** Names the code refers to and does not declare itself. Nothing when it cannot be read. */
export function freeNamesOf(code: string): string[] {
  let tree: SyntaxNode
  try {
    tree = program(code, HANDLER_OPTIONS)
  } catch {
    return []
  }
  const used = new Set<string>()
  const declared = new Set<string>()
  walk(tree, used, declared)
  return [...used].filter(name => !declared.has(name))
}

const AWAIT_PROBLEM = '`await` works only inside a function: write `async function load() { … }` and call `load()`.'

function readable(error: unknown): string {
  if (!(error instanceof Error)) return 'Invalid'
  const message = error.message.replace(/\s*\(\d+:\d+\)$/, '')
  return message
}

/** An `await` that no function surrounds. Acorn accepts it in a module, so the tree is looked through. */
function hasTopLevelAwait(node: SyntaxNode): boolean {
  if (/Function/.test(node.type)) return false
  if (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node.await)) return true
  return Object.values(node)
    .flat()
    .some(child => isNode(child) && hasTopLevelAwait(child))
}

/** Why a text is not one expression, or null. */
export function syntaxProblemOfExpression(text: string): string | null {
  try {
    // Parentheses are kept as nodes, so the end of `(a || b)` is the end of the text.
    const node = parseExpressionAt(text, 0, { ...OPTIONS, preserveParens: true })
    return text.slice(node.end).trim() ? 'This is not one expression.' : null
  } catch (error) {
    return readable(error)
  }
}

/** Why a script or the statements of a handler cannot be read, or null. */
export function syntaxProblemOfScript(code: string, isHandler = false): string | null {
  try {
    const tree = program(code, isHandler ? HANDLER_OPTIONS : OPTIONS)
    // A component or a store waiting for it would need `<Suspense>` around it.
    if (hasTopLevelAwait(tree)) return AWAIT_PROBLEM
    const exported = tree.body.find(statement => statement.type.startsWith('Export'))
    return exported ? 'A script needs no export: everything at its top level can be used.' : null
  } catch (error) {
    return readable(error)
  }
}

/** The imports of a script apart from the rest of it, so they can be written at the top of a file. */
export function splitImports(code: string): { imports: string[]; body: string } {
  if (syntaxProblemOfScript(code)) return { imports: [], body: code.trim() }
  const found = program(code).body.filter(statement => statement.type === 'ImportDeclaration')
  const imports = found.map(({ start, end }) => code.slice(start, end))
  const body = [...found].reverse().reduce((text, { start, end }) => text.slice(0, start) + text.slice(end), code)
  return { imports, body: body.trim() }
}

const VUE_IMPORT = /import\s*\{([^}]*)\}\s*from\s*['"]vue['"]/g
const DECLARATION = /\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g
const VUE_NAMES: ReadonlySet<string> = new Set(VUE_API)

/** Names of Vue's functions the code uses without importing or declaring them. Throws on unreadable code. */
export function vueImportsOf(code: string): string[] {
  const known = new Set([
    ...[...code.matchAll(VUE_IMPORT)].flatMap(match => match[1].split(',').map(name => name.trim())),
    ...[...code.matchAll(DECLARATION)].map(match => match[1]),
  ])
  const words: string[] = []
  const labels: string[] = []
  const tokens = tokenizer(code, { ecmaVersion: 'latest', sourceType: 'module' })
  for (let token = tokens.getToken(); token.type.label !== 'eof'; token = tokens.getToken()) {
    words.push(code.slice(token.start, token.end))
    labels.push(token.type.label)
  }
  const used = new Set(
    words.filter((word, index) => {
      if (labels[index] !== 'name' || !VUE_NAMES.has(word) || known.has(word)) return false
      // `item.ref` and `{ watch: 1 }` are properties, not Vue's functions.
      const isKey = labels[index + 1] === ':' && (labels[index - 1] === '{' || labels[index - 1] === ',')
      return labels[index - 1] !== '.' && !isKey
    }),
  )
  return VUE_API.filter(name => used.has(name))
}

/**
 * The same script with every top-level statement kept from stopping the ones after it: what one of them throws is
 * handed to `report` with the line it starts on, and its names stay undefined. `declared` adds statements after a
 * declaration. No line is added or removed, so a line of the result is that line of the script. Imports are blanked:
 * what they name is given to the code from outside. Only for running a script that already reads.
 */
export function guardStatements(code: string, report: string, declared: (names: string[]) => string): string {
  const lineOf = (position: number) => code.slice(0, position).split('\n').length
  const edits: Array<{ start: number; end: number; text: string }> = []
  const insert = (at: number, text: string) => edits.push({ start: at, end: at, text })
  const closing = (start: number) => `\u0020} catch (error) { ${report}(error, ${lineOf(start)}) };`

  for (const statement of program(code).body) {
    const { start, end, type } = statement
    // Hoisted and unable to throw where they stand.
    if (type === 'FunctionDeclaration' || type === 'ClassDeclaration') continue
    if (type === 'ImportDeclaration') {
      edits.push({ start, end, text: code.slice(start, end).replace(/[^\n]/g, '') })
    } else if (type !== 'VariableDeclaration') {
      insert(start, ';try { ')
      insert(end, closing(start))
    } else {
      const names = statement.declarations.flatMap(({ id }) => namesOfPattern(id))
      const first = statement.declarations[0].id!.start
      edits.push({ start, end: first, text: `;let ${names.join(', ')}; try { ;` })
      for (const { id, init } of statement.declarations) {
        // `(name = value)` for each, which the commas between them turn into one expression.
        if (!init) continue
        insert(id!.start, '(')
        insert(init.end, ')')
      }
      insert(end, `${closing(start)}${declared(names)};`)
    }
  }
  // From the end, so earlier positions stay valid.
  return [...edits]
    .map((edit, order) => ({ ...edit, order }))
    .sort((a, b) => b.start - a.start || b.end - a.end || b.order - a.order)
    .reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), code)
}
