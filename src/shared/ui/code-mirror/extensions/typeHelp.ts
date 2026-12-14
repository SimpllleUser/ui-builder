/** TypeScript's answers shown by CodeMirror: completion while typing and the type under the mouse. */
import {
  autocompletion,
  insertCompletionText,
  pickedCompletion,
  type Completion,
  type CompletionSource,
} from '@codemirror/autocomplete'
import type { Extension } from '@codemirror/state'
import { hoverTooltip } from '@codemirror/view'
import { isTypingName, type CompletionItem, type Description, type TypeClient } from '../../../lib/js-language'

const HOVER_DELAY_MS = 350
const WORD_BEFORE = /[\w$]*/

function descriptionElement({ signature, documentation }: Description): HTMLElement {
  const root = document.createElement('div')
  root.className = 'cm-type-help'
  root.append(signature)
  if (documentation) {
    const docs = document.createElement('p')
    docs.textContent = documentation
    root.append(docs)
  }
  return root
}

/** The items TypeScript offers at the cursor, in its order. */
export function typeCompletionSource(client: TypeClient): CompletionSource {
  return async context => {
    const { state, pos, explicit } = context
    const line = state.doc.lineAt(pos)
    if (!explicit && !isTypingName(state.sliceDoc(line.from, pos))) return null
    const code = state.doc.toString()
    const items = await client.complete(code, pos)
    if (context.aborted || !items.length) return null
    const wordStart = context.matchBefore(WORD_BEFORE)?.from ?? pos

    const toCompletion = (item: CompletionItem): Completion => ({
      label: item.label,
      type: item.kind,
      info: async () => {
        const description = await client.describe(code, pos, item.label)
        return description && descriptionElement(description)
      },
      apply: (view, completion, from, to) =>
        view.dispatch({
          // An item may replace more than the word, such as the dot before it when `?.` is needed.
          ...insertCompletionText(view.state, item.insert, from + item.from - wordStart, to),
          annotations: pickedCompletion.of(completion),
        }),
    })
    // TypeScript has filtered and sorted already, and is asked again after every key.
    return { from: wordStart, options: items.map(toCompletion), filter: false }
  }
}

const typeOnHover = (client: TypeClient) =>
  hoverTooltip(
    async ({ state }, position) => {
      const description = await client.hover(state.doc.toString(), position)
      if (!description) return null
      const word = state.wordAt(position)
      return {
        pos: word?.from ?? position,
        end: word?.to ?? position,
        create: () => ({ dom: descriptionElement(description) }),
      }
    },
    { hoverTime: HOVER_DELAY_MS },
  )

export const typeHelp = (client: TypeClient): Extension => [
  autocompletion({ override: [typeCompletionSource(client)] }),
  typeOnHover(client),
]
