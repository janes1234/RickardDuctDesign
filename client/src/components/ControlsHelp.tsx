// Floating, bottom left of the workspace: how to move around and the shortcuts.
import { FloatingPanel } from './FloatingPanel'
import { KeyboardIcon } from './Icons'

interface Props {
  open: boolean
  onOpen: (open: boolean) => void
}

export const ROWS: [string, string][] = [
  ['Left drag', '3D: orbit · 2D: pan'],
  ['Right drag', 'Pan'],
  ['Wheel', 'Zoom'],
  ['Click', 'Select · place'],
  ['D / A', 'Add diffuser / AHU'],
  ['R', 'Ducting'],
  ['M', 'Measure'],
  ['F3', 'Snap on or off'],
  ['F8', 'Ortho on or off (duct straights along X, Y or Z)'],
  ['V', 'Select'],
  ['Shift+click', 'Add to selection'],
  ['Drag an item', '2D: move it, or the selection'],
  ['Ctrl+A', 'Select all placed'],
  ['Ctrl+C / V', 'Copy / paste'],
  ['Ctrl+D', 'Duplicate'],
  ['Esc', 'Back to Select · clear'],
  ['Del', 'Delete selected'],
  ['F', 'Zoom to fit'],
  ['H', 'Hide the selected model elements'],
  ['3', '3D view'],
  ['Ctrl+S', 'Save the project'],
  ['Ctrl+Shift+S', 'Save as a new file'],
]

export function ControlsHelp({ open, onOpen }: Props) {
  return (
    <FloatingPanel side="left" icon={<KeyboardIcon />} title="Controls" open={open} onOpen={onOpen}>
      <table className="help">
        <tbody>
          {ROWS.map(([k, v]) => (
            <tr key={k}>
              <th>
                <kbd>{k}</kbd>
              </th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Diffusers and AHUs are placed in plan views only. Blue: clear. Red: something is in the way.</p>
    </FloatingPanel>
  )
}
