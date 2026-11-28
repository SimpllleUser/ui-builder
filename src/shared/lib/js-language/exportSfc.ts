import { vueImportsOf } from '../js-analysis'

/** The code as the script of a component, with the imports it needs. Throws on code that cannot be read. */
export function toScriptSetup(code: string): string {
  const names = vueImportsOf(code)
  const imports = names.length ? `import { ${names.join(', ')} } from 'vue'\n\n` : ''
  // A closing tag inside a text would end the block early.
  const body = code.trim().replace(/<\/script/gi, '<\\/script')
  return `<script setup>\n${imports}${body}\n</scr` + `ipt>\n`
}
