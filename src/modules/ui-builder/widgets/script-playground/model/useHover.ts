import { onScopeDispose, shallowRef, type Ref } from 'vue'
import type { TypeClient, TypeProblem } from '../../../../../shared/lib/js-language'

const DELAY_MS = 350

export interface Hover {
  row: number
  column: number
  type: string
  documentation: string
  typeErrors: string[]
  runError: string
}

interface Sources {
  client: TypeClient
  field: Ref<HTMLTextAreaElement | undefined>
  text: Ref<string>
  typeProblems: () => TypeProblem[]
  /** Errors of the run, by one-based line. */
  runErrors: () => ReadonlyMap<number, string>
}

/** The type and the errors of what the mouse rests on. The font is monospaced, so a point is a line and a column. */
export function useHover({ client, field, text, typeProblems, runErrors }: Sources) {
  const hover = shallowRef<Hover | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  let asked = ''

  const hide = () => {
    clearTimeout(timer)
    asked = ''
    hover.value = null
  }
  onScopeDispose(hide)

  const at = (event: MouseEvent) => {
    const input = field.value
    const context = document.createElement('canvas').getContext('2d')
    if (!input || !context) return null
    const style = getComputedStyle(input)
    context.font = `${style.fontSize} ${style.fontFamily}`
    const box = input.getBoundingClientRect()
    const x = event.clientX - box.left - parseFloat(style.paddingLeft) + input.scrollLeft
    const row = Math.floor((event.clientY - box.top - parseFloat(style.paddingTop)) / parseFloat(style.lineHeight))
    const column = Math.floor(x / context.measureText('0').width)
    const lines = text.value.split('\n')
    if (x < 0 || row < 0 || row >= lines.length || column >= lines[row].length) return null
    const offset = lines.slice(0, row).reduce((total, line) => total + line.length + 1, 0) + column
    return { row, column, offset }
  }

  const show = async ({ row, column, offset }: { row: number; column: number; offset: number }) => {
    const code = text.value
    const info = await client.hover(code, offset)
    const typeErrors = typeProblems()
      .filter(({ from, to }) => offset >= from && offset < Math.max(to, from + 1))
      .map(problem => problem.message)
    const runError = runErrors().get(row + 1) ?? ''
    if (asked !== `${row}:${column}` || code !== text.value) return
    if (!info && !typeErrors.length && !runError) return
    hover.value = {
      row,
      column,
      type: info?.signature ?? '',
      documentation: info?.documentation ?? '',
      typeErrors,
      runError,
    }
  }

  const move = (event: MouseEvent) => {
    const point = at(event)
    const key = point ? `${point.row}:${point.column}` : ''
    if (key === asked) return
    hide()
    if (!point) return
    asked = key
    timer = setTimeout(() => show(point), DELAY_MS)
  }

  return { hover, move, hide }
}
