/** The type declarations the code of the Code tab is checked against: the language, and Vue's reactivity. */
import reactivityTypes from '@vue/reactivity/dist/reactivity.d.ts?raw'
import runtimeCoreTypes from '@vue/runtime-core/dist/runtime-core.d.ts?raw'
import sharedTypes from '@vue/shared/dist/shared.d.ts?raw'
import { VUE_API } from '../../js-analysis'

const languageLibraries = import.meta.glob<string>(
  ['/node_modules/typescript/lib/lib.es*.d.ts', '/node_modules/typescript/lib/lib.decorators*.d.ts'],
  { query: '?raw', import: 'default', eager: true },
)

export const LIB_FOLDER = '/lib/'

/** What the sandbox puts in scope: the Vue functions without an import, console and timers. */
const globals = `
${VUE_API.map(name => `declare const ${name}: typeof import('vue').${name}`).join('\n')}
declare const console: {
  log(...data: unknown[]): void
  info(...data: unknown[]): void
  warn(...data: unknown[]): void
  error(...data: unknown[]): void
  debug(...data: unknown[]): void
  table(...data: unknown[]): void
}
declare function setTimeout(handler: () => void, delay?: number): number
declare function clearTimeout(id: number): void
declare function setInterval(handler: () => void, delay?: number): number
declare function clearInterval(id: number): void
declare function queueMicrotask(callback: () => void): void
declare function structuredClone<T>(value: T): T
// In a project with code: moving between pages and showing a message.
declare const router: { push(path: string): void }
declare function showMessage(text: string): void
declare function fetch(url: string): Promise<{ ok: boolean; status: number; json(): Promise<any> }>
// Used by the code written around a script to give a repeat's item its type.
type __Item<T> = T extends import('vue').Ref<infer V>
  ? __Item<V>
  : T extends readonly (infer E)[]
    ? E
    : T extends number
      ? number
      : any
declare function __each<T>(source: T): __Item<T>
// What a template sees of the names around it: refs unwrapped.
declare function __template<T>(names: T): import('vue').ShallowUnwrapRef<T>
`

export const MODULES: Record<string, string> = {
  vue: '/types/vue.d.ts',
  '@vue/runtime-core': '/types/runtime-core.d.ts',
  '@vue/reactivity': '/types/reactivity.d.ts',
  '@vue/shared': '/types/shared.d.ts',
}

export const GLOBALS_FILE = '/types/globals.d.ts'

export const environmentFiles = (): Map<string, string> =>
  new Map([
    ...Object.entries(languageLibraries).map(
      ([path, text]) => [LIB_FOLDER + path.slice(path.lastIndexOf('/') + 1), text] as const,
    ),
    [GLOBALS_FILE, globals],
    [MODULES.vue, "export * from '@vue/runtime-core'"],
    [MODULES['@vue/runtime-core'], runtimeCoreTypes],
    [MODULES['@vue/reactivity'], reactivityTypes],
    [MODULES['@vue/shared'], sharedTypes],
  ])
