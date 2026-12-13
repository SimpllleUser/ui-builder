/** What the wireframe writes on every component, and where, so that no label covers another. */
import type { ElementBox } from './canvasGeometry'

export const LABEL_HEIGHT = 14
/** Width of one character of the monospace label, and the padding around the text. */
const CHARACTER_WIDTH = 6.2
const LABEL_PADDING = 8
const LABEL_GAP = 2
/** Props that say what an element is about, the most telling first. */
const HINT_PROPS = ['label', 'title', 'text', 'placeholder']

export interface LabelledElement {
  id: string
  text: string
  box: ElementBox
}

export interface PlacedLabel {
  id: string
  text: string
  top: number
  left: number
}

/**
 * The component's name, followed by the element's own name, or else by what it says, and by a `note` about its
 * place in the layout.
 */
export function wireframeLabel(typeName: string, name: string, props: Record<string, unknown>, note?: string): string {
  const hint = HINT_PROPS.map(prop => props[prop]).find(value => typeof value === 'string' && value)
  const detail = name && name !== typeName ? name : hint
  return [typeName, detail, note].filter(Boolean).join(' · ')
}

const labelWidth = (text: string) => Math.round(text.length * CHARACTER_WIDTH + LABEL_PADDING)

/**
 * A label sits on the top edge of its element. A container and what is first in it often share that edge, so a label
 * that would cover an earlier one moves right, past it. Elements are expected from the outside in.
 */
export function placeLabels(elements: LabelledElement[]): PlacedLabel[] {
  const taken: Array<{ top: number; left: number; right: number }> = []
  return elements.map(({ id, text, box }) => {
    const top = Math.max(0, Math.round(box.top - LABEL_HEIGHT / 2))
    const width = labelWidth(text)
    let left = Math.max(0, Math.round(box.left))
    const covered = () =>
      taken.find(other => Math.abs(other.top - top) < LABEL_HEIGHT && left < other.right && left + width > other.left)
    for (let other = covered(); other; other = covered()) left = other.right + LABEL_GAP
    taken.push({ top, left, right: left + width })
    return { id, text, top, left }
  })
}
