import { BINDING_PATTERN, pathToJs } from '../../../entities/ui-node'

/** Text of an element as it goes between tags: `{{ }}` values stay, characters of markup are escaped. */
export function bindTextForTemplate(text: string, toCode: (inside: string) => string = pathToJs): string {
  const escape = (chunk: string) => chunk.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  let result = ''
  let last = 0
  for (const match of text.matchAll(BINDING_PATTERN)) {
    result += escape(text.slice(last, match.index)) + `{{ ${toCode(match[1])} }}`
    last = match.index + match[0].length
  }
  return result + escape(text.slice(last))
}

/** A string that has to sit inside a double-quoted attribute. */
export const escapeAttribute = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
