/**
 * Type help for a piece of code that is run inside other code: the language service reads it with what surrounds it,
 * and positions are translated so the editor only ever sees its own text.
 */
import type { TypeClient } from './language/client'

export interface CodeScope {
  /** What comes before the edited code, such as the scripts whose names it can use. */
  before: string
  after: string
}

const IMPORT_LINE = /^[ \t]*import\b.*$/gm
/** An import cannot stand inside a block; it is blanked, which keeps every position. */
const withoutImports = (code: string) => code.replace(IMPORT_LINE, line => ' '.repeat(line.length))

export function scopedTypeClient(client: TypeClient, { before, after }: CodeScope): TypeClient {
  const whole = (code: string) => `${before}${withoutImports(code)}${after}`
  const offset = before.length
  return {
    async complete(code, position) {
      const items = await client.complete(whole(code), position + offset)
      return items.map(item => ({ ...item, from: item.from - offset, to: item.to - offset }))
    },
    async check(code) {
      const problems = await client.check(whole(code))
      // Problems of the surrounding code belong to where that code is edited.
      return problems
        .filter(({ from }) => from >= offset && from <= offset + code.length)
        .map(problem => ({ ...problem, from: problem.from - offset, to: problem.to - offset }))
    },
    describe: (code, position, label) => client.describe(whole(code), position + offset, label),
    hover: (code, position) => client.hover(whole(code), position + offset),
    dispose: client.dispose,
  }
}
