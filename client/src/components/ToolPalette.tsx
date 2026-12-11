// Tool strip docked on the left edge of the workspace, always visible: Select, Diffuser,
// AHU, Ducting, Measure, the Snap and Ortho toggles, and, set apart below them, Design (routes and sizes the ducts).
// Each tool has its name floating beside it; an arrow that shows on hover hides the names.
import { useEffect, useState } from 'react'
import { AhuIcon, ObstacleIcon, ChevronIcon, DesignIcon, DiffuserIcon, DuctIcon, MeasureIcon, OrthoIcon, SelectIcon, SnapIcon } from './Icons'

export type Tool = 'select' | 'diffuser' | 'ahu' | 'obstacle' | 'duct' | 'measure'

interface Props {
  tool: Tool
  disabled: boolean
  onTool: (tool: Tool) => void
  snap: boolean
  onSnap: () => void
  ortho: boolean
  onOrtho: () => void
  /** The dev canvas is open: offer the Obstacle tool. */
  obstacles: boolean
}

const TOOLS: { id: Tool; label: string; key: string; Icon: () => React.JSX.Element }[] = [
  { id: 'select', label: 'Select', key: 'V', Icon: SelectIcon },
  { id: 'diffuser', label: 'Diffuser', key: 'D', Icon: DiffuserIcon },
  { id: 'ahu', label: 'AHU', key: 'A', Icon: AhuIcon },
  { id: 'obstacle', label: 'Obstacle', key: 'O', Icon: ObstacleIcon },
  { id: 'duct', label: 'Ducting', key: 'R', Icon: DuctIcon },
  { id: 'measure', label: 'Measure', key: 'M', Icon: MeasureIcon },
]

const NAMES_KEY = 'duct-design:tool-names'

export function ToolPalette({ tool, disabled, onTool, snap, onSnap, ortho, onOrtho, obstacles }: Props) {
  const [names, setNames] = useState(() => localStorage.getItem(NAMES_KEY) !== 'off')
  useEffect(() => localStorage.setItem(NAMES_KEY, names ? 'on' : 'off'), [names])
  return (
    <div className="palette" role="toolbar" aria-label="Tools" aria-orientation="vertical" data-names={names}>
      {TOOLS.filter(({ id }) => obstacles || id !== 'obstacle').map(({ id, label, key, Icon }) => (
        <button
          key={id}
          className="icon tool"
          aria-pressed={tool === id}
          aria-label={label}
          title={`${label} (${key})`}
          disabled={disabled && id !== 'select'}
          onClick={() => onTool(id)}
        >
          <Icon />
          <span className="tool-name" aria-hidden>
            {label} <kbd>{key}</kbd>
          </span>
        </button>
      ))}
      <button className="icon tool" aria-pressed={snap} aria-label="Snap" title={`Snap: line items up with each other (F3), ${snap ? 'on' : 'off'}`} onClick={onSnap}>
        <SnapIcon />
        <span className="tool-name" aria-hidden>
          Snap <kbd>F3</kbd>
        </span>
      </button>
      <button className="icon tool" aria-pressed={ortho} aria-label="Ortho" title={`Ortho: duct straights along X or Y only (F8), ${ortho ? 'on' : 'off'}`} onClick={onOrtho}>
        <OrthoIcon />
        <span className="tool-name" aria-hidden>
          Ortho <kbd>F8</kbd>
        </span>
      </button>
      <hr />
      {/* Not wired yet: routes and sizes the ducts in a later step. */}
      <button className="icon tool primary" disabled={disabled} aria-label="Design" title="Design the ducts (coming next)" onClick={() => {}}>
        <DesignIcon />
        <span className="tool-name" aria-hidden>
          Design
        </span>
      </button>
      <button
        className="icon names-toggle"
        title={names ? 'Hide tool names' : 'Show tool names'}
        aria-label={names ? 'Hide tool names' : 'Show tool names'}
        aria-pressed={names}
        onClick={() => setNames(!names)}
      >
        <span className="names-arrow" data-open={names}>
          <ChevronIcon />
        </span>
      </button>
    </div>
  )
}
