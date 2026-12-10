// Tool strip docked on the left edge of the workspace, always visible: Select, Diffuser,
// AHU, Ducting, and, set apart below them, Design (routes and sizes the ducts).
import { AhuIcon, DesignIcon, DiffuserIcon, DuctIcon, SelectIcon } from './Icons'

export type Tool = 'select' | 'diffuser' | 'ahu' | 'duct'

interface Props {
  tool: Tool
  disabled: boolean
  onTool: (tool: Tool) => void
}

const TOOLS: { id: Tool; label: string; key: string; Icon: () => React.JSX.Element }[] = [
  { id: 'select', label: 'Select', key: 'V', Icon: SelectIcon },
  { id: 'diffuser', label: 'Diffuser', key: 'D', Icon: DiffuserIcon },
  { id: 'ahu', label: 'AHU', key: 'A', Icon: AhuIcon },
  { id: 'duct', label: 'Ducting', key: 'R', Icon: DuctIcon },
]

export function ToolPalette({ tool, disabled, onTool }: Props) {
  return (
    <div className="palette" role="toolbar" aria-label="Tools" aria-orientation="vertical">
      {TOOLS.map(({ id, label, key, Icon }) => (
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
        </button>
      ))}
      <hr />
      {/* Not wired yet: routes and sizes the ducts in a later step. */}
      <button className="icon tool primary" disabled={disabled} aria-label="Design" title="Design the ducts (coming next)" onClick={() => {}}>
        <DesignIcon />
      </button>
    </div>
  )
}
