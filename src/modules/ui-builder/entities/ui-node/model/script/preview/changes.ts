/** What differs between two runs of the page: which elements, and which variables. */
import type { RenderPayload, ResolvedNode } from './protocol'

export enum ChangeKind {
  Changed = 'changed',
  Added = 'added',
  Removed = 'removed',
}

export interface ElementChange {
  key: string
  id: string
  kind: ChangeKind
}

export interface ValueChange {
  name: string
  /** For an element's own variable: the element and the copy of it. */
  owner?: string
  copy?: string
  before: string
  after: string
}

/** Keys of what is inside an element continue its key after one of these. */
const KEY_SEPARATORS = '/#:'
const MAX_VALUE_TEXT = 40

export const isWithin = (key: string, outer: string) =>
  key === outer || (key.startsWith(outer) && KEY_SEPARATORS.includes(key[outer.length]))

const childrenOf = (node: ResolvedNode): ResolvedNode[] => [
  ...node.children,
  ...Object.values(node.slots ?? {}).flat(),
  ...Object.values(node.rows ?? {}).flatMap(rows => rows.flatMap(row => row.nodes)),
  ...(node.page ? [node.page] : []),
]

export function* walkResolved(node: ResolvedNode, parent = ''): Generator<{ node: ResolvedNode; parent: string }> {
  yield { node, parent }
  for (const child of childrenOf(node)) yield* walkResolved(child, node.key)
}

/** What of an element itself can be seen to change; its children are compared on their own. */
const faceOf = ({ text, props, model, isHidden }: ResolvedNode) => JSON.stringify([text, props, model, isHidden])

const indexed = (tree: ResolvedNode) => new Map([...walkResolved(tree)].map(entry => [entry.node.key, entry]))

/** Of what appeared or went away only the outermost element is named. */
export function elementChanges(before: ResolvedNode, after: ResolvedNode): ElementChange[] {
  const old = indexed(before)
  const now = indexed(after)
  const changes: ElementChange[] = []
  for (const [key, { node, parent }] of now) {
    const was = old.get(key)
    if (was && faceOf(was.node) !== faceOf(node)) changes.push({ key, id: node.id, kind: ChangeKind.Changed })
    else if (!was && old.has(parent)) changes.push({ key, id: node.id, kind: ChangeKind.Added })
  }
  for (const [key, { node, parent }] of old)
    if (!now.has(key) && now.has(parent)) changes.push({ key, id: node.id, kind: ChangeKind.Removed })
  return changes
}

const shorten = (text: string) => (text.length > MAX_VALUE_TEXT ? `${text.slice(0, MAX_VALUE_TEXT)}…` : text)
const textOf = (value: unknown) => shorten(JSON.stringify(value) ?? 'undefined')

/** Variables that hold something else now. `isComparable` leaves out names that stand for another variable now. */
export function valueChanges(
  before: RenderPayload,
  after: RenderPayload,
  isComparable: (name: string) => boolean = () => true,
): ValueChange[] {
  const shared = Object.entries(after.state).flatMap(([name, value]) => {
    if (!(name in before.state) || !isComparable(name)) return []
    const [was, is] = [JSON.stringify(before.state[name]), JSON.stringify(value)]
    return was === is ? [] : [{ name, before: textOf(before.state[name]), after: textOf(value) }]
  })
  const held = new Map(before.locals.map(local => [`${local.copy} ${local.name}`, local.value]))
  const locals = after.locals.flatMap(({ copy, owner, name, value }) => {
    const was = held.get(`${copy} ${name}`)
    return was === undefined || was === value
      ? []
      : [{ name, owner, copy, before: shorten(was), after: shorten(value) }]
  })
  return [...shared, ...locals]
}
