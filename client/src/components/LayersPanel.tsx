// Left, bottom: show or hide each IFC class of the model, and our own layers.
import type { ModelInfo } from '../types'

/** Our layers, drawn by the app rather than the IFC. */
const DESIGN_LAYERS = { diffuser: 'Diffusers', ahu: 'AHUs', duct: 'Ducts' } as const

interface Props {
  info: ModelInfo | null
  /** The focused storey: only its classes and counts are listed. null: the whole building. */
  storey: { name: string; counts: Record<string, number> } | null
  /** Hidden layer keys: IFC class names, or "design:diffuser" / "design:ahu" / "design:duct". */
  hidden: Set<string>
  onToggle: (keys: string[], visible: boolean) => void
}

/** "IfcBuildingElementProxy" → "Building element proxy". */
const label = (ifcClass: string) => {
  const words = ifcClass.replace(/^Ifc/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function LayersPanel({ info, storey, hidden, onToggle }: Props) {
  const all = info?.layers ?? []
  const model = storey
    ? all.filter((l) => storey.counts[l.ifcClass]).map((l) => ({ ...l, count: storey.counts[l.ifcClass] }))
    : all
  const keys = model.map((l) => l.ifcClass)
  const allShown = keys.every((k) => !hidden.has(k))

  const row = (key: string, name: string, title: string, count?: number) => (
    <li key={key}>
      <label title={title}>
        <input type="checkbox" checked={!hidden.has(key)} onChange={(e) => onToggle([key], e.target.checked)} />
        <span className="layer-name">{name}</span>
        {count !== undefined && <span className="num muted">{count}</span>}
      </label>
    </li>
  )

  return (
    <section className="panel layers" aria-label="Layers">
      <h2>Layers</h2>
      <ul>
        {Object.entries(DESIGN_LAYERS).map(([kind, name]) => row(`design:${kind}`, name, 'Placed by you'))}
      </ul>
      {model.length > 0 && (
        <>
          <div className="layers-head">
            <h3 title={storey ? `Only what is in ${storey.name}` : undefined}>Model{storey && <span className="muted"> · {storey.name}</span>}</h3>
            <button className="link" onClick={() => onToggle(keys, !allShown)}>
              {allShown ? 'Hide all' : 'Show all'}
            </button>
          </div>
          <ul>{model.map((l) => row(l.ifcClass, label(l.ifcClass), l.ifcClass, l.count))}</ul>
        </>
      )}
    </section>
  )
}
