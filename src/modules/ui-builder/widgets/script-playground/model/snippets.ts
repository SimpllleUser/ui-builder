/** The pieces of code kept by the Code tab, each with its saved sets of temporary values. */
import type { Mocks } from '../../../../../shared/lib/js-sandbox'

export interface Scenario {
  name: string
  mocks: Mocks
}

export interface Snippet {
  id: number
  name: string
  code: string
  scenarios: Scenario[]
}

export interface Library {
  snippets: Snippet[]
  activeId: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

const isScenario = (value: unknown): value is Scenario =>
  isRecord(value) &&
  typeof value.name === 'string' &&
  isRecord(value.mocks) &&
  Object.values(value.mocks).every(mock => typeof mock === 'string')

const isSnippet = (value: unknown): value is Snippet =>
  isRecord(value) &&
  typeof value.id === 'number' &&
  typeof value.name === 'string' &&
  typeof value.code === 'string' &&
  Array.isArray(value.scenarios) &&
  value.scenarios.every(isScenario)

export const newSnippet = (id: number, name: string, code: string): Snippet => ({ id, name, code, scenarios: [] })

export const nextId = (snippets: Snippet[]) => Math.max(0, ...snippets.map(item => item.id)) + 1

/** `name`, or `name 2`, `name 3`… when it is taken. */
export function freeName(taken: string[], name: string): string {
  if (!taken.includes(name)) return name
  let index = 2
  while (taken.includes(`${name} ${index}`)) index++
  return `${name} ${index}`
}

/** What was saved, or null when there is nothing usable. */
export function parseLibrary(text: string | null): Library | null {
  try {
    const value: unknown = JSON.parse(text ?? 'null')
    if (!isRecord(value) || !Array.isArray(value.snippets)) return null
    const snippets = value.snippets.filter(isSnippet)
    if (!snippets.length) return null
    const active = snippets.find(item => item.id === value.activeId) ?? snippets[0]
    return { snippets, activeId: active.id }
  } catch {
    return null
  }
}
