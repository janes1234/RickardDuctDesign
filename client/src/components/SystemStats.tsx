// Left, top: the model that is loaded, the air terminals it already has, and the system
// placed on it so far.
import type { Equipment, ModelInfo } from '../types'

interface Props {
  info: ModelInfo | null
  equipment: Equipment[]
  /** The focused storey's name, or null for the whole building. */
  storey: string | null
}

const fmt = (n: number, digits = 0) => n.toLocaleString(undefined, { maximumFractionDigits: digits })

export function SystemStats({ info, equipment, storey }: Props) {
  const diffusers = equipment.filter((e) => e.kind === 'diffuser')
  const ahus = equipment.filter((e) => e.kind === 'ahu')
  const placedAirflow = diffusers.reduce((sum, d) => sum + (d.airflowLps ?? 0), 0)
  const inModel = info?.terminals ?? []
  const known = inModel.filter((t) => t.airflow?.lps != null)
  const modelAirflow = known.reduce((sum, t) => sum + t.airflow!.lps!, 0)
  const unknown = inModel.length - known.length
  const noUnit = inModel.filter((t) => t.airflow && t.airflow.lps === null).length

  return (
    <section className="panel stats" aria-label="System stats">
      <h2>System</h2>
      <dl>
        <dt>Terminals in model</dt>
        <dd className="num">{inModel.length}</dd>
        <dt>Diffusers placed</dt>
        <dd className="num">{diffusers.length}</dd>
        <dt>Total airflow</dt>
        <dd className="num">{fmt(placedAirflow + modelAirflow)} L/s</dd>
        <dt>AHUs</dt>
        <dd className="num">{ahus.length}</dd>
        <dt>Ducts</dt>
        <dd className="num">0</dd>
      </dl>
      {unknown > 0 && (
        <p className="muted small">
          {unknown} terminal{unknown === 1 ? '' : 's'} in the model not counted in the airflow:{' '}
          {noUnit ? `${noUnit} give no unit` : ''}
          {noUnit && unknown - noUnit ? ', ' : ''}
          {unknown - noUnit ? `${unknown - noUnit} give no airflow` : ''}.
        </p>
      )}
      <h2>Model</h2>
      {info ? (
        <dl>
          <dt>File</dt>
          <dd title={info.name}>{info.name}</dd>
          <dt>Schema</dt>
          <dd className="num">{info.schema}</dd>
          <dt>Showing</dt>
          <dd title={storey ?? 'All storeys'}>{storey ?? 'All storeys'}</dd>
        </dl>
      ) : (
        <p className="muted">No model. Import an IFC file.</p>
      )}
    </section>
  )
}
