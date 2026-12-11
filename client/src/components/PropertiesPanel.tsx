// Right, below the views: what is selected. An IFC element shows what IfcOpenShell
// read for it (attributes, type, storey, property and quantity sets), with the airflow
// of an air terminal and "Increase size" for a duct; a placed diffuser or AHU shows its
// own data, which can be edited.
import { useEffect, useState } from 'react'
import { getElement } from '../api'
import { flexFor } from '../viewer/equipment'
import type { Duct, DuctSize, ElementData, Equipment, GrowResult, Selection, TerminalInfo } from '../types'

interface Props {
  selection: Selection
  modelId: string | null
  equipment: Equipment[]
  /** Air terminals already in the model, with their airflow. */
  terminals: TerminalInfo[]
  /** Ducts made bigger with "Increase size", by GlobalId (not saved). */
  grown: Map<string, GrowResult>
  growing: boolean
  onGrow: (guid: string) => void
  storeyName: (guid: string) => string
  onEdit: (id: string, patch: Partial<Equipment>) => void
  onDelete: (id: string | string[]) => void
  ducts: Duct[]
  onDeleteDucts: (ids: string[]) => void
}

function Rows({ rows }: { rows: [string, unknown][] }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== '')
  if (!shown.length) return <p className="muted">None</p>
  return (
    <table className="props-table">
      <tbody>
        {shown.map(([k, v], i) => (
          <tr key={`${k}-${i}`}>
            <th>{k}</th>
            <td className={typeof v === 'number' ? 'num' : undefined}>{String(v)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** "Flow 0.25" with no unit stays as it is: Revit writes m³/s or ft³/s, and it does not say which. */
function airflowText(a: TerminalInfo['airflow']) {
  if (!a) return 'Not in the file'
  if (a.lps !== null) return `${a.lps.toLocaleString(undefined, { maximumFractionDigits: 1 })} L/s`
  const v = a.value.toLocaleString(undefined, { maximumSignificantDigits: 4 })
  return a.unit ? `${v} ${a.unit}` : `${v} (no unit in the file)`
}

const sizeText = (s: DuctSize) => (s.shape === 'round' ? `Ø${s.diameterMm} mm` : `${s.widthMm} × ${s.heightMm} mm`)

/** An IFC4 duct segment, or an IFC2X3 flow segment typed as one. */
const isDuct = (d: ElementData) => d.ifcClass === 'IfcDuctSegment' || !!d.type?.startsWith('IfcDuctSegmentType')

type IfcProps = Pick<Props, 'terminals' | 'grown' | 'growing' | 'onGrow'> & { modelId: string; guid: string }

function IfcProperties({ modelId, guid, terminals, grown, growing, onGrow }: IfcProps) {
  // The answer for the guid it was asked for: a newer pick makes an older answer stale.
  const [result, setResult] = useState<{ guid: string; data?: ElementData; error?: string } | null>(null)
  useEffect(() => {
    let live = true
    getElement(modelId, guid).then(
      (data) => live && setResult({ guid, data }),
      (e: Error) => live && setResult({ guid, error: e.message }),
    )
    return () => {
      live = false
    }
  }, [modelId, guid])

  if (result?.guid !== guid) return <p className="muted">Reading…</p>
  if (!result.data) return <p className="bad">{result.error}</p>
  const data = result.data
  const terminal = terminals.find((t) => t.guid === guid)
  const g = grown.get(guid)
  return (
    <>
      <div className="props-head">
        <span className="props-class">{data.ifcClass}</span>
        <span className="props-name">{data.name || 'Unnamed'}</span>
      </div>
      {terminal && <Rows rows={[['Airflow', airflowText(terminal.airflow)]]} />}
      {isDuct(data) && (
        <div className="props-grow">
          {g && (
            <Rows
              rows={[
                ['Size in the file', sizeText(g.before)],
                ['Size now', sizeText(g.after)],
              ]}
            />
          )}
          <button onClick={() => onGrow(guid)} disabled={growing}>
            Increase size
          </button>
          <p className="muted small">Adds 1 m to the width and height (or diameter) through IfcOpenShell. Not saved: import the model again to undo.</p>
        </div>
      )}
      <Rows
        rows={[
          ['GlobalId', data.guid],
          ['Storey', data.storey],
          ['Type', data.type],
          ['Predefined type', data.predefinedType],
          ['Material', data.material],
          ...Object.entries(data.attributes).filter(([k]) => k !== 'PredefinedType'),
        ]}
      />
      {Object.entries(data.sets).map(([name, props]) => (
        <details key={name} open>
          <summary>{name}</summary>
          <Rows rows={Object.entries(props)} />
        </details>
      ))}
    </>
  )
}

function EquipmentProperties({
  e,
  storey,
  onEdit,
  onDelete,
}: {
  e: Equipment
  storey: string
  onEdit: Props['onEdit']
  onDelete: Props['onDelete']
}) {
  const mm = (m: number) => Math.round(m * 1000)
  return (
    <>
      <div className="props-head">
        <span className="props-class">{{ diffuser: 'Diffuser', ahu: 'AHU', obstacle: 'Obstacle' }[e.kind]}</span>
        <span className="props-name">{e.name}</span>
      </div>
      <form className="props-form" onSubmit={(ev) => ev.preventDefault()}>
        <label>
          Name
          <input key={`${e.id}-name`} defaultValue={e.name} onBlur={(ev) => onEdit(e.id, { name: ev.target.value || e.name })} />
        </label>
        {e.kind === 'diffuser' && (
          <label>
            Airflow
            <span className="with-unit">
              <input
                key={`${e.id}-q`}
                className="num"
                type="number"
                min="0"
                step="any"
                defaultValue={e.airflowLps ?? ''}
                onBlur={(ev) => {
                  const q = Number(ev.target.value)
                  if (ev.target.value !== '' && q >= 0) onEdit(e.id, { airflowLps: q })
                }}
              />
              L/s
            </span>
          </label>
        )}
        {e.kind === 'obstacle' &&
          (
            [
              ['Length', 'w'],
              ['Width', 'd'],
              ['Height', 'h'],
            ] as const
          ).map(([label, k]) => (
            <label key={k}>
              {label}
              <span className="with-unit">
                <input
                  key={`${e.id}-${k}-${e.size[k]}`}
                  className="num"
                  type="number"
                  min="10"
                  step="100"
                  defaultValue={mm(e.size[k])}
                  onBlur={(ev) => {
                    const v = Number(ev.target.value)
                    if (v >= 10) onEdit(e.id, { size: { ...e.size, [k]: v / 1000 } })
                  }}
                  onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
                />
                mm
              </span>
            </label>
          ))}
      </form>
      <Rows
        rows={[
          ['Storey', storey],
          ['Size', `${mm(e.size.w)} × ${mm(e.size.d)} × ${mm(e.size.h)} mm`],
          ['X', `${e.at.x.toFixed(3)} m`],
          ['Y', `${e.at.y.toFixed(3)} m`],
          ['Underside Z', `${e.at.z.toFixed(3)} m`],
        ]}
      />
      <button className="danger" onClick={() => onDelete(e.id)} title="Delete (Del)">
        Delete
      </button>
    </>
  )
}

export function PropertiesPanel({ selection, modelId, equipment, terminals, grown, growing, onGrow, storeyName, onEdit, onDelete, ducts, onDeleteDucts }: Props) {
  const ids = selection?.kind === 'equipment' ? selection.ids : []
  const placed = ids.length === 1 ? equipment.find((e) => e.id === ids[0]) : undefined
  return (
    <section className="panel props" aria-label="Properties">
      <h2>Properties</h2>
      <div className="props-body">
        {selection?.kind === 'ifc' && modelId ? (
          <>
            {selection.guids.length > 1 && <p className="muted">{selection.guids.length} elements selected. Showing the last one clicked.</p>}
            <IfcProperties modelId={modelId} guid={selection.guids.at(-1)!} terminals={terminals} grown={grown} growing={growing} onGrow={onGrow} />
          </>
        ) : selection?.kind === 'flex' ? (
          <FlexProperties diffusers={equipment.filter((e) => selection.ids.includes(e.id))} ducts={ducts} />
        ) : selection?.kind === 'duct' ? (
          <DuctProperties runs={ducts.filter((d) => selection.ids.includes(d.id))} storeyName={storeyName} onDelete={onDeleteDucts} />
        ) : placed ? (
          <EquipmentProperties e={placed} storey={storeyName(placed.storeyGuid)} onEdit={onEdit} onDelete={onDelete} />
        ) : ids.length > 1 ? (
          <MultiProperties items={equipment.filter((e) => ids.includes(e.id))} onDelete={onDelete} />
        ) : (
          <p className="muted">Click an element to see its properties.</p>
        )}
      </div>
    </section>
  )
}

/** Flexible duct, drawn by itself from each diffuser to the nearest duct: what it serves and
 *  how long it is. It goes when the diffuser or the duct does. */
function FlexProperties({ diffusers, ducts }: { diffusers: Equipment[]; ducts: Duct[] }) {
  const flex = diffusers.map((d) => ({ d, f: flexFor(d, ducts) }))
  const one = flex.length === 1 ? flex[0] : null
  return (
    <>
      <div className="props-head">
        <span className="props-class">Flexible duct</span>
        <span className="props-name">{one ? `to ${one.d.name}` : `${flex.length} flex`}</span>
      </div>
      <Rows
        rows={[
          ['Diameter', 'Ø200 mm (until Design sizes it)'],
          ['Length (m)', flex.reduce((s, x) => s + (x.f?.length ?? 0), 0).toFixed(2)],
          ['Straight reach (m)', one?.f ? `${one.f.reach.toFixed(2)} of 1.50 allowed` : null],
          ['Diffuser airflow (L/s)', one?.d.airflowLps],
        ]}
      />
    </>
  )
}

/** Drawn duct runs: where, how long, and Delete. Sizes come with Design. */
function DuctProperties({ runs, storeyName, onDelete }: { runs: Duct[]; storeyName: Props['storeyName']; onDelete: Props['onDeleteDucts'] }) {
  const length = runs.reduce((sum, r) => sum + r.points.slice(1).reduce((s, b, i) => s + Math.hypot(b.x - r.points[i].x, b.y - r.points[i].y, b.z - r.points[i].z), 0), 0)
  return (
    <>
      <div className="props-head">
        <span className="props-class">Duct branch</span>
        <span className="props-name">{runs.length > 1 ? `${runs.length} branches` : `Branch ${runs[0].branch}`}</span>
      </div>
      <Rows
        rows={[
          ['Storey', runs.length === 1 ? storeyName(runs[0].storeyGuid) : null],
          ['Sections', runs.reduce((n, r) => n + r.points.length - 1, 0)],
          ['Length (m)', length.toFixed(2)],
          ['Centreline level (m)', runs.length === 1 ? runs[0].points[0].z.toFixed(2) : null],
        ]}
      />
      <button className="danger" onClick={() => onDelete(runs.map((r) => r.id))} title="Delete (Del)">
        Delete
      </button>
    </>
  )
}

/** Several placed items: what is in the selection, and Delete for all of them. */
function MultiProperties({ items, onDelete }: { items: Equipment[]; onDelete: Props['onDelete'] }) {
  const diffusers = items.filter((e) => e.kind === 'diffuser')
  const airflow = diffusers.reduce((sum, d) => sum + (d.airflowLps ?? 0), 0)
  return (
    <>
      <div className="props-head">
        <span className="props-class">Selection</span>
        <span className="props-name">{items.length} items</span>
      </div>
      <table className="props-table">
        <tbody>
          <tr>
            <th>Diffusers</th>
            <td className="num">{diffusers.length}</td>
          </tr>
          <tr>
            <th>AHUs</th>
            <td className="num">{items.length - diffusers.length}</td>
          </tr>
          <tr>
            <th>Airflow</th>
            <td className="num">{airflow.toLocaleString()} L/s</td>
          </tr>
        </tbody>
      </table>
      <p className="muted small">Ctrl+C copy · Ctrl+D duplicate · Del delete</p>
      <button className="danger" onClick={() => onDelete(items.map((e) => e.id))}>
        Delete {items.length}
      </button>
    </>
  )
}
