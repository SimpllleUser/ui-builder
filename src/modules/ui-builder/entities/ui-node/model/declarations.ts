import { emptyLike } from './dataSources'
import { expressionToJs, type HelperName } from './expressionToJs'
import { jsLiteral, jsString } from './jsLiteral'
import type { Project } from './types'

const INDENT = '  '

/** What a project knows besides the starting values of its variables: how they are filled, and its shared styles. */
export type VariableSettings = Pick<Project, 'computed' | 'sources' | 'styleClasses'>

export interface Declarations {
  /** `const x = ref(…)` and `computed(…)` lines. */
  lines: string[]
  /** The requests that fill the data sources. */
  requests: string[]
  usesComputed: boolean
}

export function declarations(
  names: string[],
  state: Record<string, unknown>,
  settings: VariableSettings,
  helpers: Set<HelperName>,
): Declarations {
  const computed = settings.computed ?? {}
  const sources = Object.entries(settings.sources ?? {}).filter(([name]) => names.includes(name))
  const loading = new Set(sources.map(([, source]) => source.loadingVariable))
  const known = new Set(names)
  const initial = (name: string) => {
    if (loading.has(name)) return true
    const value = name in state ? state[name] : ''
    return sources.some(([source]) => source === name) ? emptyLike(value) : value
  }
  const refs = names.filter(name => !Object.hasOwn(computed, name))
  const derived = names.filter(name => Object.hasOwn(computed, name))
  const formula = (name: string) =>
    expressionToJs(computed[name], known, helpers, input => (known.has(input) ? `${input}.value` : 'undefined'))
  return {
    lines: [
      ...refs.map(name => `const ${name} = ref(${jsLiteral(initial(name), 0)})`),
      ...derived.map(name => `const ${name} = computed(() => ${formula(name)})`),
    ],
    requests: sources.map(([name, { url, loadingVariable }]) =>
      [
        `fetch(${jsString(url)})`,
        `${INDENT}.then(response => response.json())`,
        `${INDENT}.then(data => (${name}.value = data))`,
        `${INDENT}.catch(error => console.error(error))`,
        ...(loadingVariable ? [`${INDENT}.finally(() => (${loadingVariable}.value = false))`] : []),
      ].join('\n'),
    ),
    usesComputed: derived.length > 0,
  }
}
