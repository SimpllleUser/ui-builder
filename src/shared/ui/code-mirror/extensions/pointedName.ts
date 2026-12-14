import { ViewPlugin, type EditorView } from '@codemirror/view'
import { nameAt } from '../../../lib/js-language'

function nameUnder(view: EditorView, { clientX: x, clientY: y }: MouseEvent): string | null {
  const found = view.posAndSideAtCoords({ x, y })
  if (!found) return null
  // The position is a place between two characters; the side says which of them the mouse is on.
  const index = found.assoc < 0 ? found.pos - 1 : found.pos
  const box = view.coordsForChar(index)
  // Beside the text the nearest character is found, but the mouse is not on it.
  const isOnCharacter = !!box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
  return isOnCharacter ? nameAt(view.state.doc.toString(), index) : null
}

/** Tells at once which name the mouse is on, and when it leaves it. */
export const pointedName = (report: (name: string | null) => void) =>
  ViewPlugin.define(
    () => {
      let pointed: string | null = null
      const point = (name: string | null) => {
        if (name !== pointed) report((pointed = name))
      }
      return { point, destroy: () => point(null) }
    },
    {
      eventHandlers: {
        mousemove(event, view) {
          this.point(nameUnder(view, event))
        },
        mouseleave() {
          this.point(null)
        },
      },
    },
  )
