/**
 * A parameter without a type is `any`, which has no members to offer. TypeScript can infer one from how the function
 * is called and used (its "infer type from usage" fix). The result is only used to answer completion: the code is not
 * changed and type errors are not checked against these guesses.
 */
import ts from 'typescript'

/** The diagnostics that say a parameter or variable is implicitly `any`. */
const IMPLICIT_ANY: ReadonlySet<number> = new Set([7006, 7019, 7031, 7044, 7047, 7051])
const FIX_NAME = 'inferFromUsage'
/** The member being typed at the end of a text: `.`, `?.` or `.nam`. */
const MEMBER_BEING_TYPED = /\??\.(?:[A-Za-z_$][\w$]*)?$/
/** A whole chain being typed, such as `cart.items[0].na`, from its first name. */
const CHAIN_BEING_TYPED = /[A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*|\[[^[\]\n]*\])*\??\.(?:[A-Za-z_$][\w$]*)?$/
/** An annotation that says nothing, which a guess from the function's body can do better than. */
const KNOWS_NOTHING = /\{(?:any|any\[\])\}/

export const isMemberAccess = (code: string, position: number) => MEMBER_BEING_TYPED.test(code.slice(0, position))

/**
 * Takes out what is being typed, keeping every position: a half-written chain would be read as how the parameter is
 * used. A `0` stays in its place so the statement remains whole.
 */
export function withoutTypedMember(code: string, position: number): string {
  const before = code.slice(0, position)
  const chain = CHAIN_BEING_TYPED.exec(before)?.[0]
  const kept = chain
    ? before.slice(0, -chain.length) + '0'.padEnd(chain.length)
    : before.replace(MEMBER_BEING_TYPED, found => ' '.repeat(found.length))
  return kept + code.slice(position)
}

/** The same code with every function body emptied, so only the calls say what the parameters are. */
export function withoutFunctionBodies(code: string): string {
  const file = ts.createSourceFile('main.js', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)
  const characters = [...code.split('')]
  const blank = (from: number, to: number) => {
    for (let index = from; index < to; index++) if (characters[index] !== '\n') characters[index] = ' '
  }
  const visit = (node: ts.Node) => {
    if (!ts.isFunctionLike(node) || !node.parameters.length || !('body' in node) || !node.body) {
      ts.forEachChild(node, visit)
      return
    }
    const body = node.body as ts.Node
    const [from, to] = [body.getStart(), body.getEnd()]
    if (ts.isBlock(body)) blank(from + 1, to - 1)
    else {
      blank(from, to)
      characters[from] = '0'
    }
  }
  visit(file)
  return characters.join('')
}

type Fix = readonly ts.TextChange[]

/** The JSDoc each inference would insert into the code now loaded, one entry per function. */
export function inferredFixes(service: ts.LanguageService, file: string): Fix[] {
  const diagnostics = [...service.getSemanticDiagnostics(file), ...service.getSuggestionDiagnostics(file)]
  const fixes = new Map<string, Fix>()
  for (const { code, start, length } of diagnostics) {
    if (!IMPLICIT_ANY.has(code) || start === undefined) continue
    const changes = service
      .getCodeFixesAtPosition(file, start, start + (length ?? 0), [code], {}, {})
      .find(fix => fix.fixName === FIX_NAME)
      ?.changes.flatMap(change => change.textChanges)
    // One fix annotates every parameter of a function, so each of its parameters offers the same one.
    if (changes?.length) fixes.set(JSON.stringify(changes), changes)
  }
  return [...fixes.values()]
}

/**
 * What the calls say wins; the use inside the body only fills in where they say nothing. A guess of `any` is dropped:
 * written in, it would override the type a callback gets from the function it is passed to.
 */
export function preferCalls(fromCalls: Fix[], fromUse: Fix[]): Fix[] {
  const isInformative = (fix: Fix) => !fix.some(({ newText }) => KNOWS_NOTHING.test(newText))
  const known = fromCalls.filter(isInformative)
  const covered = new Set(known.map(fix => fix[0].span.start))
  return [...known, ...fromUse.filter(fix => isInformative(fix) && !covered.has(fix[0].span.start))]
}

/** The code with the annotations in, and where a position of the original code ended up. */
export function annotate(code: string, fixes: Fix[], position: number) {
  const added = new Map<number, string>()
  for (const { span, newText } of fixes.flat()) added.set(span.start, (added.get(span.start) ?? '') + newText)
  const ordered = [...added].sort(([first], [second]) => second - first)
  const annotated = ordered.reduce((text, [at, insert]) => text.slice(0, at) + insert + text.slice(at), code)
  const shift = ordered.reduce((total, [at, insert]) => total + (at < position ? insert.length : 0), 0)
  return { code: annotated, position: position + shift }
}
