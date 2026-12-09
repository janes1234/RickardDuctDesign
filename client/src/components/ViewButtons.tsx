// Right, top: 3D, a plan per storey, the four sides, and Fit. Opening a plan focuses
// its storey: 3D and the sides then show that storey only, until "All storeys".
// 3D, sides and Fit are icons; storeys keep their names (there is no symbol for "Level 3").
import type { ReactNode } from 'react'
import type { ViewId } from '../types'
import { CubeIcon, FitIcon, SideIcon } from './Icons'

interface Props {
  view: ViewId
  storeys: { guid: string; name: string }[]
  /** The storey every view is limited to; null: the whole building. */
  focus: string | null
  disabled: boolean
  onView: (view: ViewId) => void
  onAllStoreys: () => void
  onFit: () => void
}

const SIDES = [
  ['front', 'Front'],
  ['back', 'Back'],
  ['left', 'Left'],
  ['right', 'Right'],
] as const

export function ViewButtons({ view, storeys, focus, disabled, onView, onAllStoreys, onFit }: Props) {
  const button = (id: ViewId, label: ReactNode, title: string, className?: string) => (
    <button
      key={id}
      className={className}
      aria-pressed={view === id}
      aria-label={title}
      disabled={disabled}
      title={title}
      onClick={() => onView(id)}
    >
      {label}
    </button>
  )
  return (
    <section className="panel views" aria-label="Views">
      <div className="views-head">
        <h2>View</h2>
        <button className="icon" disabled={disabled} onClick={onFit} title="Zoom to fit (F)" aria-label="Zoom to fit">
          <FitIcon />
        </button>
      </div>
      <div className="view-row">
        {button(
          '3d',
          <>
            <CubeIcon /> 3D
          </>,
          '3D: look only (3)',
        )}
        {SIDES.map(([id, label]) => button(id, <SideIcon side={id} />, `${label} elevation`, 'icon'))}
      </div>
      <h3>Plans</h3>
      <div className="view-list">
        {storeys.length ? (
          <>
            <button
              className="view-all"
              aria-pressed={focus === null}
              disabled={disabled}
              title="Show every storey in 3D and the sides"
              onClick={onAllStoreys}
            >
              All storeys
            </button>
            {[...storeys].reverse().map((s) =>
              button(
                `plan:${s.guid}`,
                s.name,
                `Plan of ${s.name}; 3D and the sides then show only this storey`,
                // Focused but looking at it in 3D or a side: marked, not pressed.
                focus === s.guid && view !== `plan:${s.guid}` ? 'focused' : undefined,
              ),
            )}
          </>
        ) : (
          <span className="muted">No storeys</span>
        )}
      </div>
    </section>
  )
}
