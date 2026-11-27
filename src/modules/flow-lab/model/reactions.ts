import { watch } from 'vue'
import { readPath, type Scope } from '../formula'
import { EntityKind, entitiesOf, TriggerKind, type FlowSchema } from './schema'

function watchedText(scope: Scope, path: string[]): string {
  try {
    return JSON.stringify(readPath(scope, path)) ?? ''
  } catch {
    return ''
  }
}

/**
 * Watches the paths of every `ON CHANGE` action. Returns what stops them all, pending delays included.
 * `seen` holds what each reaction last ran for and outlives a restart, so a change made by saving a formula
 * (or one still waiting for its delay) is not lost.
 */
export function startReactions(
  schema: FlowSchema,
  scope: Scope,
  seen: Map<string, string>,
  run: (name: string) => void,
): () => void {
  const stops = entitiesOf(schema, EntityKind.Action).flatMap(({ name, trigger }) => {
    if (trigger.kind !== TriggerKind.Change) return []
    const path = trigger.path.split('.')
    const key = `${name}:${trigger.path}`
    const read = () => watchedText(scope, path)
    let timer: ReturnType<typeof setTimeout> | undefined
    const fire = () => {
      seen.set(key, read())
      run(name)
    }
    const schedule = () => {
      clearTimeout(timer)
      if (trigger.debounceMs) timer = setTimeout(fire, trigger.debounceMs)
      else fire()
    }
    const stopWatching = watch(read, schedule)
    if (!seen.has(key)) seen.set(key, read())
    else if (seen.get(key) !== read()) schedule()
    return [
      () => {
        clearTimeout(timer)
        stopWatching()
      },
    ]
  })
  return () => stops.forEach(stop => stop())
}
