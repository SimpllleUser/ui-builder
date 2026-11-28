import { tokenizer } from 'acorn'
import { VUE_API } from './vueApi'

const VUE_IMPORT = /import\s*\{([^}]*)\}\s*from\s*['"]vue['"]/g
const DECLARATION = /\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g
const VUE_NAMES: ReadonlySet<string> = new Set(VUE_API)

/** Names of Vue's functions the code relies on having without an import. */
function missingImports(code: string): string[] {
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

/** The code as the script of a component, with the imports it needs. Throws on code that cannot be read. */
export function toScriptSetup(code: string): string {
  const names = missingImports(code)
  const imports = names.length ? `import { ${names.join(', ')} } from 'vue'\n\n` : ''
  // A closing tag inside a text would end the block early.
  const body = code.trim().replace(/<\/script/gi, '<\\/script')
  return `<script setup>\n${imports}${body}\n</scr` + `ipt>\n`
}
