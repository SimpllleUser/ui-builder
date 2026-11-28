import { computed, ref, shallowRef, watch } from 'vue'
import { freeName, newSnippet, nextId, parseLibrary, type Library, type Snippet } from './snippets'
import { SAMPLE_CODE } from './sample'
import type { Mocks } from '../../../../../shared/lib/js-sandbox'

const STORAGE_KEY = 'flow-lab:js-snippets'
/** Where the single piece of code, and the one the sample replaced, were kept before there were snippets. */
const OLD_CODE_KEY = 'flow-lab:js'
const OLD_PREVIOUS_KEY = 'flow-lab:js-previous'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function save(library: Library) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library))
  } catch {
    // Without storage the snippets just do not survive a reload.
  }
}

function load(): Library {
  const saved = parseLibrary(read(STORAGE_KEY))
  if (saved) return saved
  const first = newSnippet(1, 'Мій код', read(OLD_CODE_KEY) ?? SAMPLE_CODE)
  const previous = read(OLD_PREVIOUS_KEY)
  return { snippets: previous ? [first, newSnippet(2, 'Попередній код', previous)] : [first], activeId: first.id }
}

export function useSnippets() {
  const library = ref(load())
  watch(library, save, { deep: true, immediate: true })

  const active = computed(
    () => library.value.snippets.find(item => item.id === library.value.activeId) ?? library.value.snippets[0],
  )
  const code = computed({ get: () => active.value.code, set: value => (active.value.code = value) })
  const names = () => library.value.snippets.map(item => item.name)

  const select = (id: number) => (library.value.activeId = id)
  const add = (name: string, text: string) => {
    const snippet = newSnippet(nextId(library.value.snippets), freeName(names(), name), text)
    library.value.snippets.push(snippet)
    select(snippet.id)
  }
  const rename = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed || trimmed === active.value.name) return
    active.value.name = freeName(names(), trimmed)
  }

  /** The last deleted one, so a slip can be taken back. */
  const removed = shallowRef<Snippet | null>(null)
  const remove = () => {
    if (library.value.snippets.length < 2) return
    const index = library.value.snippets.indexOf(active.value)
    removed.value = library.value.snippets.splice(index, 1)[0]
    select(library.value.snippets[Math.max(0, index - 1)].id)
  }
  const restore = () => {
    const snippet = removed.value
    if (!snippet) return
    removed.value = null
    library.value.snippets.push({
      ...snippet,
      id: nextId(library.value.snippets),
      name: freeName(names(), snippet.name),
    })
    select(library.value.snippets[library.value.snippets.length - 1].id)
  }

  /** Saving under a name already used replaces that scenario. */
  const saveScenario = (name: string, mocks: Mocks) => {
    const scenario = { name: name.trim(), mocks: { ...mocks } }
    if (!scenario.name) return
    const at = active.value.scenarios.findIndex(item => item.name === scenario.name)
    if (at < 0) active.value.scenarios.push(scenario)
    else active.value.scenarios.splice(at, 1, scenario)
  }
  const removeScenario = (name: string) => {
    active.value.scenarios = active.value.scenarios.filter(item => item.name !== name)
  }

  return { library, active, code, select, add, rename, remove, removed, restore, saveScenario, removeScenario }
}
