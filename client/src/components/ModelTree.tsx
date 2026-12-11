// Left panel, Tree tab: Storey › IFC class › element, plus the diffusers and AHUs placed on
// each storey and its duct branches › sections. An eye shows or hides a storey, a class within it, or one element. Clicking a
// storey's name opens it in 3D (as the storey list did); the chevron expands it. Picking an
// element in the workspace expands the tree down to it and scrolls it into view.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Duct, Equipment, Selection } from '../types'
import { sectionKey, sectionLengths } from '../branches'
import { ChevronIcon, CollapseAllIcon, ExpandAllIcon, EyeIcon } from './Icons'

export type TreeGroup = { ifcClass: string; items: { localId: number; guid: string; name: string }[] }

interface Props {
  storeys: { guid: string; name: string }[]
  /** Each storey's elements by class, by storey GlobalId. */
  tree: Map<string, TreeGroup[]>
  equipment: Equipment[]
  ducts: Duct[]
  /** Placed items and duct sections hidden here (ids, and keys from sectionKey). */
  hiddenDesign: Set<string>
  onDesign: (keys: string[], visible: boolean) => void
  /** Hidden IFC classes (the Layers tab) and single elements (this tree). */
  hiddenClasses: Set<string>
  hiddenItems: Set<number>
  focus: string | null
  selection: Selection
  disabled: boolean
  onItems: (ids: number[], visible: boolean) => void
  onSelect: (sel: Selection) => void
  onStorey: (guid: string) => void
  onAllStoreys: () => void
}

const EQUIPMENT_GROUPS = [
  ['diffuser', 'Diffusers'],
  ['ahu', 'AHUs'],
  ['obstacle', 'Obstacles'],
] as const

/** "IfcBuildingElementProxy" → "Building element proxy". */
export const classLabel = (ifcClass: string) => {
  const words = ifcClass.replace(/^Ifc/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function ModelTree(props: Props) {
  const { storeys, tree, equipment, ducts, hiddenClasses, hiddenItems, focus, selection, disabled } = props
  const [open, setOpen] = useState<Set<string>>(new Set())
  const list = useRef<HTMLUListElement>(null)

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (!next.delete(key)) next.add(key)
      return next
    })

  // A pick in the workspace: open its storey and class, then bring its row into view.
  const selectedKey = selection?.kind === 'ifc' ? selection.guids.at(-1)! : selection?.kind === 'equipment' || selection?.kind === 'duct' ? selection.ids[0] : null
  useEffect(() => {
    if (!selectedKey) return
    let path: string[] | null = null
    const placed = equipment.find((e) => e.id === selectedKey)
    const branch = ducts.find((d) => d.id === selectedKey)
    if (placed) path = [placed.storeyGuid, `${placed.storeyGuid}/${placed.kind}`]
    else if (branch) path = [branch.storeyGuid, `${branch.storeyGuid}/ducts`]
    else
      for (const [storey, groups] of tree) {
        const g = groups.find((g) => g.items.some((i) => i.guid === selectedKey))
        if (g) path = [storey, `${storey}/${g.ifcClass}`]
      }
    if (!path) return
    setOpen((prev) => (path.every((k) => prev.has(k)) ? prev : new Set([...prev, ...path])))
    requestAnimationFrame(() =>
      list.current?.querySelector(`[data-key="${CSS.escape(selectedKey)}"]`)?.scrollIntoView({ block: 'nearest' }),
    )
  }, [selectedKey, tree, equipment, ducts])

  // Model elements selected together (Shift/Ctrl+click), with what their eyes need.
  const multi =
    selection?.kind === 'ifc' && selection.guids.length > 1
      ? [...tree.values()].flat().flatMap((g) => g.items.filter((i) => selection.guids.includes(i.guid)).map((i) => ({ id: i.localId, ifcClass: g.ifcClass, guid: i.guid })))
      : null
  const sectionKeys = (d: Duct) => d.points.slice(1).map((_, i) => sectionKey(d, i))
  const isHidden = (ifcClass: string, id: number) => hiddenClasses.has(ifcClass) || hiddenItems.has(id)
  const eye = (ids: { id: number; ifcClass: string }[], what: string) => {
    const off = ids.filter((x) => isHidden(x.ifcClass, x.id)).length
    const state = !ids.length || off === 0 ? 'on' : off === ids.length ? 'off' : 'some'
    const label = `${state === 'off' ? 'Show' : 'Hide'} ${what}`
    return (
      <button
        className="icon eye"
        data-state={state}
        title={label}
        aria-label={label}
        disabled={disabled || !ids.length}
        onClick={(e) => {
          e.stopPropagation()
          props.onItems(
            ids.map((x) => x.id),
            state === 'off',
          )
        }}
      >
        <EyeIcon state={state} />
      </button>
    )
  }

  /** The eye of placed items and duct sections, by their keys. */
  const designEye = (keys: string[], what: string) => {
    const off = keys.filter((k) => props.hiddenDesign.has(k)).length
    const state = off === 0 ? 'on' : off === keys.length ? 'off' : 'some'
    const label = `${state === 'off' ? 'Show' : 'Hide'} ${what}`
    return (
      <button
        className="icon eye"
        data-state={state}
        title={label}
        aria-label={label}
        disabled={disabled || !keys.length}
        onClick={(e) => {
          e.stopPropagation()
          props.onDesign(keys, state === 'off')
        }}
      >
        <EyeIcon state={state} />
      </button>
    )
  }

  const row = (key: string, depth: number, label: ReactNode, opts: { expandable?: boolean; selected?: boolean; tail?: ReactNode; onClick?: () => void; title?: string }) => (
    <div
      className="tree-row"
      style={{ paddingLeft: depth * 14 }}
      aria-selected={opts.selected || undefined}
      data-key={key}
      title={opts.title}
    >
      {opts.expandable ? (
        <button className="icon chevron-btn" aria-label={open.has(key) ? 'Collapse' : 'Expand'} aria-expanded={open.has(key)} onClick={() => toggle(key)}>
          <span className="tree-chevron" data-open={open.has(key)}>
            <ChevronIcon />
          </span>
        </button>
      ) : (
        <span className="chevron-btn" />
      )}
      <button className="tree-label" disabled={disabled} onClick={opts.onClick ?? (opts.expandable ? () => toggle(key) : undefined)}>
        {label}
      </button>
      {opts.tail}
    </div>
  )

  if (!storeys.length) return <p className="muted panel">No storeys</p>

  // Every storey and every group in it, down to the elements.
  const expandAll = () =>
    setOpen(
      new Set(
        storeys.flatMap((s) => [
          s.guid,
          ...(tree.get(s.guid) ?? []).map((g) => `${s.guid}/${g.ifcClass}`),
          ...EQUIPMENT_GROUPS.map(([kind]) => `${s.guid}/${kind}`),
          `${s.guid}/ducts`,
          ...ducts.filter((d) => d.storeyGuid === s.guid).map((d) => d.id),
        ]),
      ),
    )

  return (
    <ul className="tree" role="tree" aria-label="Model tree" ref={list}>
      <li>
        {row('all', 0, 'All storeys', {
          selected: focus === null,
          onClick: props.onAllStoreys,
          title: 'Show every storey',
          tail: (
            <span className="tree-tools">
              <button className="icon" title="Expand all" aria-label="Expand all" onClick={expandAll}>
                <ExpandAllIcon />
              </button>
              <button className="icon" title="Collapse all" aria-label="Collapse all" disabled={!open.size} onClick={() => setOpen(new Set())}>
                <CollapseAllIcon />
              </button>
            </span>
          ),
        })}
      </li>
      {[...storeys].reverse().map((s) => {
        const groups = tree.get(s.guid) ?? []
        const ids = groups.flatMap((g) => g.items.map((i) => ({ id: i.localId, ifcClass: g.ifcClass })))
        const placed = equipment.filter((e) => e.storeyGuid === s.guid)
        const branches = ducts.filter((d) => d.storeyGuid === s.guid).sort((a, b) => a.branch - b.branch)
        const sKey = s.guid
        return (
          <li key={sKey} role="treeitem" aria-expanded={open.has(sKey)}>
            {row(sKey, 0, <strong>{s.name}</strong>, {
              expandable: true,
              selected: focus === s.guid,
              onClick: () => props.onStorey(s.guid),
              title: `${s.name} in 3D; every view then shows only this storey`,
              tail: eye(ids, s.name),
            })}
            {open.has(sKey) && (
              <ul role="group">
                {EQUIPMENT_GROUPS.map(([kind, name]) => {
                  const items = placed.filter((e) => e.kind === kind)
                  if (!items.length) return null
                  const gKey = `${s.guid}/${kind}`
                  return (
                    <li key={gKey} role="treeitem" aria-expanded={open.has(gKey)}>
                      {row(gKey, 1, name, {
                        expandable: true,
                        tail: (
                          <>
                            <span className="num muted">{items.length}</span>
                            {designEye(
                              items.map((e) => e.id),
                              `${name.toLowerCase()} on ${s.name}`,
                            )}
                          </>
                        ),
                      })}
                      {open.has(gKey) && (
                        <ul role="group">
                          {items.map((e) => (
                            <li key={e.id} role="treeitem">
                              {row(e.id, 2, e.name, {
                                selected: selection?.kind === 'equipment' && selection.ids.includes(e.id),
                                onClick: () => props.onSelect({ kind: 'equipment', ids: [e.id] }),
                                tail: designEye([e.id], e.name),
                              })}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
                {branches.length > 0 && (
                  <li role="treeitem" aria-expanded={open.has(`${sKey}/ducts`)}>
                    {row(`${sKey}/ducts`, 1, 'Ducts', {
                      expandable: true,
                      tail: (
                        <>
                          <span className="num muted">{branches.length}</span>
                          {designEye(branches.flatMap(sectionKeys), `ducts on ${s.name}`)}
                        </>
                      ),
                    })}
                    {open.has(`${sKey}/ducts`) && (
                      <ul role="group">
                        {branches.map((d) => {
                          const lengths = sectionLengths(d)
                          return (
                            <li key={d.id} role="treeitem" aria-expanded={open.has(d.id)}>
                              {row(d.id, 2, `Branch ${d.branch}`, {
                                expandable: true,
                                selected: selection?.kind === 'duct' && selection.ids.includes(d.id),
                                onClick: () => props.onSelect({ kind: 'duct', ids: [d.id] }),
                                tail: (
                                  <>
                                    <span className="num muted">{lengths.length}</span>
                                    {designEye(sectionKeys(d), `branch ${d.branch}`)}
                                  </>
                                ),
                              })}
                              {open.has(d.id) && (
                                <ul role="group">
                                  {lengths.map((len, i) => (
                                    <li key={i} role="treeitem">
                                      {row(sectionKey(d, i), 3, `Section ${d.branch}.${i + 1}`, {
                                        onClick: () => props.onSelect({ kind: 'duct', ids: [d.id] }),
                                        title: `${len.toFixed(2)} m`,
                                        tail: (
                                          <>
                                            <span className="num muted">{len.toFixed(2)} m</span>
                                            {designEye([sectionKey(d, i)], `section ${d.branch}.${i + 1}`)}
                                          </>
                                        ),
                                      })}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </li>
                )}
                {groups.map((g) => {
                  const gKey = `${s.guid}/${g.ifcClass}`
                  return (
                    <li key={gKey} role="treeitem" aria-expanded={open.has(gKey)}>
                      {row(gKey, 1, classLabel(g.ifcClass), {
                        expandable: true,
                        title: g.ifcClass,
                        tail: (
                          <>
                            <span className="num muted">{g.items.length}</span>
                            {eye(
                              g.items.map((i) => ({ id: i.localId, ifcClass: g.ifcClass })),
                              `${classLabel(g.ifcClass).toLowerCase()} on ${s.name}`,
                            )}
                          </>
                        ),
                      })}
                      {/* shortcut: every row of an open class is rendered; window the list if a class runs to thousands. */}
                      {open.has(gKey) && (
                        <ul role="group">
                          {g.items.map((i) => (
                            <li key={i.guid} role="treeitem">
                              {row(i.guid, 2, i.name, {
                                selected: selection?.kind === 'ifc' && selection.guids.includes(i.guid),
                                onClick: () => props.onSelect({ kind: 'ifc', guids: [i.guid] }),
                                title: `${i.name} (${g.ifcClass})`,
                                // On a row in a multi-selection, the eye hides (or shows) all of it.
                                tail:
                                  multi && multi.some((x) => x.guid === i.guid)
                                    ? eye(multi, `the ${multi.length} selected`)
                                    : eye([{ id: i.localId, ifcClass: g.ifcClass }], i.name),
                              })}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}
