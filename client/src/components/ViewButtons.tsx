// The view cube buttons float top-right over the workspace (3D, the six sides, Fit), so they
// stay in reach with the panels collapsed. Top and bottom need a storey (pick one in the
// model tree); the four sides work on the whole building too.
import type { ViewId } from '../types'
import { CubeIcon, FitIcon, ViewCubeIcon, type Face } from './Icons'

const SIDES: [Face, string][] = [
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['front', 'Front'],
  ['back', 'Back'],
  ['left', 'Left'],
  ['right', 'Right'],
]

interface ViewProps {
  view: ViewId
  /** The storey every view is limited to; null: the whole building. */
  focus: string | null
  disabled: boolean
  onView: (view: ViewId) => void
  onFit: () => void
}

export function ViewButtons({ view, focus, disabled, onView, onFit }: ViewProps) {
  const idOf = (face: Face): ViewId | null =>
    face === 'top' || face === 'bottom' ? (focus ? `${face === 'top' ? 'plan' : 'bottom'}:${focus}` : null) : face
  return (
    <div className="viewbar" role="toolbar" aria-label="Views">
      <button className="icon tool" aria-pressed={view === '3d'} aria-label="3D" disabled={disabled} title="3D: look only (3)" onClick={() => onView('3d')}>
        <CubeIcon />
      </button>
      <hr />
      {SIDES.map(([face, label]) => {
        const id = idOf(face)
        const title = id ? `${label} view` : `${label} view: pick a storey first`
        return (
          <button
            key={face}
            className="icon tool"
            aria-pressed={view === id}
            aria-label={title}
            title={title}
            disabled={disabled || !id}
            onClick={() => id && onView(id)}
          >
            <ViewCubeIcon face={face} />
          </button>
        )
      })}
      <hr />
      <button className="icon tool" disabled={disabled} onClick={onFit} title="Zoom to fit (F)" aria-label="Zoom to fit">
        <FitIcon />
      </button>
    </div>
  )
}
