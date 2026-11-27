/** A number per entity that survives renaming, so the UI keeps what it knows about a block. */
export function createIdentity() {
  const ids = new Map<string, number>()
  let lastId = 0

  const keyOf = (name: string): number => {
    const known = ids.get(name)
    if (known !== undefined) return known
    ids.set(name, ++lastId)
    return lastId
  }
  const rename = (renames: ReadonlyMap<string, string>) => {
    const moved = [...renames].map(([from, to]) => [to, keyOf(from)] as const)
    for (const from of renames.keys()) ids.delete(from)
    for (const [to, id] of moved) ids.set(to, id)
  }

  return { keyOf, rename }
}
