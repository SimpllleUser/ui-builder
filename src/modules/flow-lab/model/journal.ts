import { ref } from 'vue'

export interface JournalEntry {
  id: number
  action: string
  target: string
  before: unknown
  after: unknown
  time: number
}

const MAX_ENTRIES = 100

export function useJournal() {
  const entries = ref<JournalEntry[]>([])
  let lastId = 0
  /** Newest first. */
  const record = (entry: Omit<JournalEntry, 'id' | 'time'>) => {
    entries.value = [{ ...entry, id: ++lastId, time: Date.now() }, ...entries.value].slice(0, MAX_ENTRIES)
  }
  const clear = () => {
    entries.value = []
  }
  return { entries, record, clear }
}
