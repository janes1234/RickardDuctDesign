/**
 * Shows single elements. Any hidden class holding one of them is turned back on with only the
 * rest of it hidden one by one: the last switch wins. Changes the sets; returns those classes.
 */
export function showItems(ids: number[], hiddenClasses: Set<string>, hiddenItems: Set<number>, classIds: Map<string, number[]>) {
  const wanted = new Set(ids)
  const reopened: string[] = []
  for (const c of [...hiddenClasses]) {
    const all = classIds.get(c) ?? []
    if (!all.some((id) => wanted.has(id))) continue
    hiddenClasses.delete(c)
    for (const id of all) if (!wanted.has(id)) hiddenItems.add(id)
    reopened.push(c)
  }
  for (const id of ids) hiddenItems.delete(id)
  return reopened
}
