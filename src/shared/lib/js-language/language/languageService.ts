/** TypeScript's language service over the one file being edited. It reads the code and never runs it. */
import ts from 'typescript'
import { VUE_API } from '../../js-analysis'
import { environmentFiles, GLOBALS_FILE, LIB_FOLDER, MODULES } from './environment'
import {
  annotate,
  inferredFixes,
  isMemberAccess,
  preferCalls,
  withoutFunctionBodies,
  withoutTypedMember,
} from './inferParameters'
import { CompletionKind, type CompletionItem, type Description, type TypeProblem } from './protocol'

// JavaScript, so the code is typed by what it does, without asking for annotations.
const FILE = '/main.js'
const MAX_ITEMS = 100
/** A member keyed by a symbol, such as Vue's internal `[RefSymbol]`: nothing to type by hand. */
const isSymbolMember = ({ insertText }: ts.CompletionEntry) => /^\[[A-Za-z_$]/.test(insertText ?? '')
// "… implicitly has an any type": normal for JavaScript without annotations, so not reported. Strict `any` checks
// stay on in the options, because without them any property may be read from a plain object.
const IMPLICIT_ANY_CODES = { first: 7000, last: 7999 }
const isImplicitAny = ({ code }: ts.Diagnostic) => code >= IMPLICIT_ANY_CODES.first && code <= IMPLICIT_ANY_CODES.last
const PREFIX = /[A-Za-z_$][\w$]*$/

const OPTIONS: ts.CompilerOptions = {
  allowJs: true,
  // Report type errors in JavaScript too.
  checkJs: true,
  strict: true,
  // With strict null checks, ordinary JavaScript such as `{ tags: [] }` or `ref(null)` filled later is an error.
  strictNullChecks: false,
  target: ts.ScriptTarget.ES2023,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  // The file is a module: top-level await works and its names do not clash with the globals.
  moduleDetection: ts.ModuleDetectionKind.Force,
  lib: ['lib.es2023.d.ts'],
  skipLibCheck: true,
  noEmit: true,
}

const KINDS: ReadonlyMap<ts.ScriptElementKind, CompletionKind> = new Map([
  [ts.ScriptElementKind.memberFunctionElement, CompletionKind.Method],
  [ts.ScriptElementKind.memberVariableElement, CompletionKind.Property],
  [ts.ScriptElementKind.memberGetAccessorElement, CompletionKind.Property],
  [ts.ScriptElementKind.functionElement, CompletionKind.Function],
  [ts.ScriptElementKind.localFunctionElement, CompletionKind.Function],
  [ts.ScriptElementKind.keyword, CompletionKind.Keyword],
  [ts.ScriptElementKind.interfaceElement, CompletionKind.Type],
  [ts.ScriptElementKind.typeElement, CompletionKind.Type],
])

const VUE_NAMES: ReadonlySet<string> = new Set(VUE_API)
/** Between the names of the code itself ("11") and everything global ("15"). */
const VUE_RANK = '12'

export function createLanguageService() {
  const files = environmentFiles()
  let code = ''
  let version = 0

  const read = (path: string) => (path === FILE ? code : files.get(path))
  const host: ts.LanguageServiceHost = {
    getCompilationSettings: () => OPTIONS,
    getScriptFileNames: () => [FILE, GLOBALS_FILE],
    getScriptVersion: path => (path === FILE ? String(version) : '0'),
    getScriptSnapshot: path => {
      const text = read(path)
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text)
    },
    getCurrentDirectory: () => '/',
    getDefaultLibFileName: () => `${LIB_FOLDER}lib.d.ts`,
    fileExists: path => read(path) !== undefined,
    readFile: read,
    resolveModuleNameLiterals: literals =>
      literals.map(({ text }) => {
        const resolvedFileName = MODULES[text]
        return {
          resolvedModule: resolvedFileName ? { resolvedFileName, extension: ts.Extension.Dts } : undefined,
        }
      }),
  }
  // Library names in `lib` are looked up beside the default library.
  OPTIONS.lib = ['lib.es2023.d.ts']
  const service = ts.createLanguageService(host)

  const load = (next: string) => {
    if (next === code) return
    code = next
    version++
  }

  /**
   * Loads the code to answer about a position. For a member (`item.`) parameters get the types inferred for them,
   * which moves the position by what was written in before it.
   */
  function loadFor(source: string, position: number): { position: number; shift: number } {
    if (!isMemberAccess(source, position)) {
      load(source)
      return { position, shift: 0 }
    }
    const typed = withoutTypedMember(source, position)
    load(typed)
    const fromUse = inferredFixes(service, FILE)
    load(withoutFunctionBodies(typed))
    const fixes = preferCalls(inferredFixes(service, FILE), fromUse)
    const annotated = annotate(source, fixes, position)
    load(annotated.code)
    return { position: annotated.position, shift: annotated.position - position }
  }

  function complete(source: string, position: number): CompletionItem[] {
    const at = loadFor(source, position)
    const found = service.getCompletionsAtPosition(FILE, at.position, { includeCompletionsWithInsertText: true })
    if (!found) return []
    const prefix = PREFIX.exec(source.slice(0, position))?.[0] ?? ''
    const wanted = prefix.toLowerCase()
    const rank = (entry: ts.CompletionEntry) => (VUE_NAMES.has(entry.name) ? VUE_RANK : entry.sortText)
    return (
      found.entries
        // `warning` entries are bare words seen in the file, not something known to exist here.
        .filter(entry => entry.kind !== ts.ScriptElementKind.warning && entry.name.toLowerCase().startsWith(wanted))
        .filter(entry => !isSymbolMember(entry))
        // Helpers of the declarations themselves.
        .filter(entry => !entry.name.startsWith('__'))
        // The inference records a bare `x.` as a property with no name.
        .filter(entry => entry.name && entry.name !== '""')
        // A name already written in full is not offered again, so Enter starts a new line.
        .filter(entry => entry.name !== prefix)
        .sort((a, b) => rank(a).localeCompare(rank(b)) || a.name.localeCompare(b.name))
        .slice(0, MAX_ITEMS)
        .map(entry => {
          const span = entry.replacementSpan
          const from = span ? span.start - at.shift : position - prefix.length
          return {
            kind: KINDS.get(entry.kind) ?? CompletionKind.Variable,
            label: entry.name,
            insert: entry.insertText ?? entry.name,
            from,
            to: span ? span.start - at.shift + span.length : position,
          }
        })
    )
  }

  function describe(source: string, position: number, label: string): Description | null {
    const at = loadFor(source, position)
    const details = service.getCompletionEntryDetails(FILE, at.position, label, {}, undefined, {}, undefined)
    if (!details) return null
    return {
      signature: ts.displayPartsToString(details.displayParts),
      documentation: ts.displayPartsToString(details.documentation),
    }
  }

  /** Errors of meaning only: a syntax error is already reported by the run. */
  function check(source: string): TypeProblem[] {
    load(source)
    return service
      .getSemanticDiagnostics(FILE)
      .filter(item => item.category === ts.DiagnosticCategory.Error && !isImplicitAny(item))
      .map(({ start = 0, length = 0, messageText }) => ({
        from: start,
        to: start + length,
        message: ts.flattenDiagnosticMessageText(messageText, '\n'),
      }))
  }

  function hover(source: string, position: number): Description | null {
    load(source)
    const info = service.getQuickInfoAtPosition(FILE, position)
    if (!info) return null
    return {
      // JavaScript's `name.property = …` makes TypeScript also call the name a module, which only confuses here.
      signature: ts.displayPartsToString(info.displayParts).replace(/^module [^\n]+\n(?=\S)/, ''),
      documentation: ts.displayPartsToString(info.documentation),
    }
  }

  return { complete, describe, check, hover }
}
