import { tokenizer } from 'acorn'
import { VUE_API } from '../js-analysis'

export enum JsPartKind {
  Plain = 'plain',
  Keyword = 'keyword',
  Literal = 'literal',
  Comment = 'comment',
  Vue = 'vue',
}

export interface JsPart {
  kind: JsPartKind
  text: string
}

const VUE_WORDS: ReadonlySet<string> = new Set(VUE_API)
/** Words acorn reads as names, which still read as keywords. */
const SOFT_KEYWORDS: ReadonlySet<string> = new Set(['let', 'async', 'await', 'of', 'static', 'get', 'set'])
const LITERAL_TOKENS: ReadonlySet<string> = new Set(['num', 'string', 'template', 'regexp', '`'])

interface Range {
  start: number
  end: number
  kind: JsPartKind
}

function kindOf(label: string, keyword: string | undefined, word: string): JsPartKind {
  if (keyword) return JsPartKind.Keyword
  if (LITERAL_TOKENS.has(label)) return JsPartKind.Literal
  if (label !== 'name') return JsPartKind.Plain
  if (SOFT_KEYWORDS.has(word)) return JsPartKind.Keyword
  return VUE_WORDS.has(word) ? JsPartKind.Vue : JsPartKind.Plain
}

/** Colours what can be read; half-typed code is plain from the point the reading stops. */
function ranges(code: string): Range[] {
  const found: Range[] = []
  try {
    const tokens = tokenizer(code, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      onComment: (_block, _text, start, end) => found.push({ start, end, kind: JsPartKind.Comment }),
    })
    for (let token = tokens.getToken(); token.type.label !== 'eof'; token = tokens.getToken()) {
      const { start, end, type } = token
      const kind = kindOf(type.label, type.keyword, code.slice(start, end))
      if (kind !== JsPartKind.Plain) found.push({ start, end, kind })
    }
  } catch {
    // An unfinished string or comment: the rest stays plain.
  }
  return found.sort((a, b) => a.start - b.start)
}

/** The code cut into lines of coloured parts that together are exactly the same text. */
export function highlightJs(code: string): JsPart[][] {
  const lines: JsPart[][] = [[]]
  const push = (text: string, kind: JsPartKind) => {
    text.split('\n').forEach((piece, index) => {
      if (index) lines.push([])
      if (piece) lines[lines.length - 1].push({ kind, text: piece })
    })
  }
  let position = 0
  for (const { start, end, kind } of ranges(code)) {
    if (start < position) continue
    push(code.slice(position, start), JsPartKind.Plain)
    push(code.slice(start, end), kind)
    position = end
  }
  push(code.slice(position), JsPartKind.Plain)
  return lines
}

export interface MarkedPart extends JsPart {
  isMarked: boolean
}

interface Mark {
  from: number
  to: number
}

/** Splits the parts so that exactly the characters inside a range can be underlined. */
export function markRanges(lines: JsPart[][], marks: Mark[]): MarkedPart[][] {
  let lineStart = 0
  return lines.map(parts => {
    let position = lineStart
    const marked = parts.flatMap(({ kind, text }) => {
      const start = position
      const end = (position += text.length)
      const inside = marks.flatMap(({ from, to }) => [from, to]).filter(edge => edge > start && edge < end)
      const edges = [...new Set([start, ...inside, end])].sort((a, b) => a - b)
      return edges.slice(0, -1).map((edge, index) => ({
        kind,
        text: text.slice(edge - start, edges[index + 1] - start),
        isMarked: marks.some(({ from, to }) => edge >= from && edge < to),
      }))
    })
    // An error at the very end of a line ("something is missing") still needs a place to be underlined.
    if (marks.some(({ from }) => from === position)) marked.push({ kind: JsPartKind.Plain, text: ' ', isMarked: true })
    lineStart = position + 1
    return marked
  })
}
