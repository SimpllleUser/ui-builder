/** What was done in Preview and what each of those things changed, newest last. */
import { shallowRef } from 'vue'
import type { ElementChange, ValueChange } from './changes'

export enum InteractionKind {
  Action = 'action',
  Input = 'input',
  Code = 'code',
  /** Changes nobody asked for just now: a timer, an answered request. */
  Later = 'later',
}

export interface Interaction {
  id: number
  kind: InteractionKind
  title: string
  variables: ValueChange[]
  elements: ElementChange[]
  /** The page it led to. */
  page?: string
}

export interface Observation {
  variables: ValueChange[]
  elements: ElementChange[]
  page?: string
}

const MAX_ENTRIES = 30
const LATER_TITLE = 'Later (a timer or a request)'

const isSameVariable = (a: ValueChange, b: ValueChange) => a.name === b.name && a.copy === b.copy

/** One change from the first value to the last; what ends where it began is no change. */
function mergedValues(held: ValueChange[], next: ValueChange[]): ValueChange[] {
  const merged = [...held]
  for (const change of next) {
    const at = merged.findIndex(item => isSameVariable(item, change))
    if (at < 0) merged.push(change)
    else merged[at] = { ...change, before: merged[at].before }
  }
  return merged.filter(change => change.before !== change.after)
}

const mergedElements = (held: ElementChange[], next: ElementChange[]) => [
  ...new Map([...held, ...next].map(change => [change.key, change])).values(),
]

export function createInteractionLog() {
  const entries = shallowRef<Interaction[]>([])
  let serial = 0
  /** The entry that what changes now belongs to. */
  let open: number | null = null

  const add = (kind: InteractionKind, title: string) => {
    const entry: Interaction = { id: ++serial, kind, title, variables: [], elements: [] }
    entries.value = [...entries.value, entry].slice(-MAX_ENTRIES)
    return entry.id
  }

  return {
    entries,
    /** Something was done. Typing on in the same field stays one entry. */
    begin(kind: InteractionKind, title: string): number {
      const last = entries.value.at(-1)
      const isMoreTyping = kind === InteractionKind.Input && last?.kind === kind && last.title === title
      return (open = isMoreTyping ? last.id : add(kind, title))
    },
    /** It has been dealt with: what changes from now on happens on its own. */
    end(id: number) {
      if (open === id) open = null
    },
    observe({ variables, elements, page }: Observation) {
      if (!variables.length && !elements.length && !page) return
      const last = entries.value.at(-1)
      const target = open ?? (last?.kind === InteractionKind.Later ? last.id : add(InteractionKind.Later, LATER_TITLE))
      entries.value = entries.value.map(entry =>
        entry.id === target
          ? {
              ...entry,
              variables: mergedValues(entry.variables, variables),
              elements: mergedElements(entry.elements, elements),
              page: page ?? entry.page,
            }
          : entry,
      )
    },
    clear() {
      entries.value = []
      open = null
    },
  }
}
