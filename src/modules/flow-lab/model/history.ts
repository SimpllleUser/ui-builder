import { computed, shallowRef } from 'vue'

const MAX_STEPS = 50

/** Undo and redo over whole snapshots. The present is owned by the caller. */
export function createHistory<T>() {
  const past = shallowRef<T[]>([])
  const future = shallowRef<T[]>([])

  /** Remembers what is about to be replaced. A new change ends the redo branch. */
  const record = (present: T) => {
    past.value = [...past.value, present].slice(-MAX_STEPS)
    future.value = []
  }
  const move = (from: typeof past, to: typeof past, present: T): T | undefined => {
    const next = from.value.at(-1)
    if (next === undefined) return undefined
    from.value = from.value.slice(0, -1)
    to.value = [...to.value, present]
    return next
  }

  return {
    record,
    undo: (present: T) => move(past, future, present),
    redo: (present: T) => move(future, past, present),
    canUndo: computed(() => past.value.length > 0),
    canRedo: computed(() => future.value.length > 0),
  }
}
