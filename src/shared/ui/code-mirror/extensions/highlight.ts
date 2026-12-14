import { syntaxTree } from '@codemirror/language'
import type { EditorState, Range } from '@codemirror/state'
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from '@codemirror/view'
import { VUE_API } from '../../../lib/js-analysis'

/** The classes the theme colours. */
export enum SyntaxClass {
  Keyword = 'cm-js-keyword',
  Literal = 'cm-js-literal',
  Comment = 'cm-js-comment',
  Vue = 'cm-js-vue',
}

export interface SyntaxRange {
  from: number
  to: number
  kind: SyntaxClass
}

const VUE_WORDS: ReadonlySet<string> = new Set(VUE_API)
const TEMPLATE = 'TemplateString'
const INTERPOLATION = 'Interpolation'
const NAMED_KINDS: ReadonlyMap<string, SyntaxClass> = new Map([
  ['String', SyntaxClass.Literal],
  ['Number', SyntaxClass.Literal],
  ['RegExp', SyntaxClass.Literal],
  ['BooleanLiteral', SyntaxClass.Keyword],
  ['LineComment', SyntaxClass.Comment],
  ['BlockComment', SyntaxClass.Comment],
])
/** The parser names a keyword after itself: `const`, `return`, `async`. Everything else starts with a capital. */
const KEYWORD_NODE = /^[a-z]+$/

/** What is coloured between two positions, in order and without overlaps. Names of Vue's functions stand out. */
export function syntaxRanges(state: EditorState, from = 0, to = state.doc.length): SyntaxRange[] {
  const found: SyntaxRange[] = []
  const add = (start: number, end: number, kind: SyntaxClass) => {
    if (end > start) found.push({ from: start, to: end, kind })
  }
  syntaxTree(state).iterate({
    from,
    to,
    enter: node => {
      if (node.name === TEMPLATE) {
        // Only the text of a template is a literal; the code inside `${}` is coloured as code.
        let start = node.from
        for (const inner of node.node.getChildren(INTERPOLATION)) {
          add(start, inner.from, SyntaxClass.Literal)
          start = inner.to
        }
        add(start, node.to, SyntaxClass.Literal)
        return undefined
      }
      const isVueName = node.name === 'VariableName' && VUE_WORDS.has(state.sliceDoc(node.from, node.to))
      const kind = isVueName
        ? SyntaxClass.Vue
        : (NAMED_KINDS.get(node.name) ?? (KEYWORD_NODE.test(node.name) ? SyntaxClass.Keyword : undefined))
      if (!kind) return undefined
      add(node.from, node.to, kind)
      return false
    },
  })
  return found.sort((a, b) => a.from - b.from)
}

const decorate = (view: EditorView): DecorationSet => {
  const marks: Range<Decoration>[] = view.visibleRanges.flatMap(({ from, to }) =>
    syntaxRanges(view.state, from, to).map(range => Decoration.mark({ class: range.kind }).range(range.from, range.to)),
  )
  return Decoration.set(marks, true)
}

/** Colours the code on screen. */
export const syntaxColors = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = decorate(view)
    }
    update({ view, docChanged, viewportChanged, startState, state }: ViewUpdate) {
      // Long code is parsed in the background, which changes the tree without changing the text.
      const isParsedFurther = syntaxTree(startState) !== syntaxTree(state)
      if (docChanged || viewportChanged || isParsedFurther) this.decorations = decorate(view)
    }
  },
  { decorations: plugin => plugin.decorations },
)
