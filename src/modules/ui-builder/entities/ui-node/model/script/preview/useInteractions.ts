/** The link between the running code and the page: what changed after an action, and who shows a variable. */
import { computed, shallowRef } from 'vue'
import { declarationsOf } from '../../../../../../../shared/lib/js-analysis'
import type { UiNode } from '../../types'
import { ChangeKind, elementChanges, valueChanges, walkResolved } from './changes'
import { createInteractionLog, InteractionKind } from './interactionLog'
import type { ProgramSources } from './program'
import type { RenderPayload, WatchedVariable } from './protocol'

/** What is pointed at: a variable, or elements by key. */
export type Mark = { variable: WatchedVariable } | { keys: string[] }

export function useInteractions(
  output: () => RenderPayload,
  elements: () => Map<string, UiNode>,
  watchVariable: (variable: WatchedVariable | null) => void,
  program: () => ProgramSources,
) {
  const log = createInteractionLog()
  const flash = shallowRef<{ keys: string[] }>({ keys: [] })
  const mark = shallowRef<Mark | null>(null)
  /** What the run last said shows the watched variable. */
  const readers = shallowRef<string[]>([])
  let baseline: RenderPayload | null = null

  const nameOfKey = (key: string) => {
    const tree = output().tree
    const entry = tree && [...walkResolved(tree)].find(({ node }) => node.key === key)
    return (entry && elements().get(entry.node.id)?.name) || 'element'
  }

  /** What each page declares, read once for a run: it is asked about every variable of every render. */
  const declared = new Map<string, Set<string>>()
  const namesOfPage = (pageId: string) => {
    let names = declared.get(pageId)
    if (!names) {
      const script = program().pages.find(page => page.id === pageId)?.script ?? ''
      declared.set(pageId, (names = new Set(declarationsOf(script).map(item => item.name))))
    }
    return names
  }

  const observe = (next: RenderPayload) => {
    const before = baseline
    if (!next.tree) return
    baseline = next
    if (!before?.tree) return
    const isMoved = before.pageId !== next.pageId
    const changed = isMoved ? [] : elementChanges(before.tree, next.tree)
    // After a move only what is shared can be compared: a page's names are other variables.
    const isComparable = (name: string) => !isMoved || !namesOfPage(next.pageId).has(name)
    const page = isMoved ? program().pages.find(item => item.id === next.pageId)?.name : undefined
    log.observe({ variables: valueChanges(before, next, isComparable), elements: changed, page })
    const visible = changed.filter(change => change.kind !== ChangeKind.Removed)
    if (visible.length) flash.value = { keys: visible.map(change => change.key) }
  }

  const markedKeys = computed(() => {
    const target = mark.value
    if (!target) return []
    return 'keys' in target ? target.keys : readers.value
  })

  return {
    entries: log.entries,
    flash,
    markedKeys,
    observe,
    nameOfKey,
    setReaders: (keys: string[]) => (readers.value = keys),
    mark(target: Mark | null) {
      const wasWatching = !!mark.value && 'variable' in mark.value
      mark.value = target
      readers.value = []
      if (target && 'variable' in target) watchVariable(target.variable)
      else if (wasWatching) watchVariable(null)
    },
    /** Follows an action until `done` has resolved. */
    follow(kind: InteractionKind, title: string, done: Promise<void>) {
      const id = log.begin(kind, title)
      void done.then(() => log.end(id))
    },
    /** A new run: `previous` is what to compare its first page with, when it takes over from a run. */
    reset(previous: RenderPayload | null) {
      baseline = previous
      declared.clear()
      mark.value = null
      readers.value = []
      if (!previous) log.clear()
    },
  }
}
