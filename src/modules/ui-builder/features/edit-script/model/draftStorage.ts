/** Unapplied code kept between reloads, one list for each project. */
export interface Draft {
  text: string
  /** What was saved when typing began. */
  base: string
}

export type Drafts = Record<string, Draft>

const PREFIX = 'ui-builder:code-drafts:'

const isDraft = (value: unknown): value is Draft =>
  typeof value === 'object' &&
  value !== null &&
  'text' in value &&
  typeof value.text === 'string' &&
  'base' in value &&
  typeof value.base === 'string'

export function loadDrafts(projectId: string): Drafts {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREFIX + projectId) ?? '{}')
    if (typeof value !== 'object' || value === null) return {}
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, Draft] => isDraft(entry[1])))
  } catch {
    return {}
  }
}

export function saveDrafts(projectId: string, drafts: Drafts) {
  try {
    if (Object.keys(drafts).length) localStorage.setItem(PREFIX + projectId, JSON.stringify(drafts))
    else localStorage.removeItem(PREFIX + projectId)
  } catch {
    // Without storage, or when it is full, the drafts last until the page is reloaded.
  }
}
