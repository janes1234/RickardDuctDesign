// Tool strip docked on an edge of the workspace (dragged by its handle, see useDockableToolbar),
// always visible: Select, Diffuser, AHU, Ducting, Measure, the Snap and Ortho toggles, and, set
// apart after them, Design (routes and sizes the ducts). Every item is placed absolutely and moved
// with a transform, so turning between upright and flat is a glide, not a jump.
// Each tool has its name floating beside it; an arrow that shows on hover hides the names.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useDockableToolbar } from './useDockableToolbar'
import { AhuIcon, GripIcon, ObstacleIcon, ChevronIcon, DesignIcon, DiffuserIcon, DuctIcon, MeasureIcon, OrthoIcon, SelectIcon, SnapIcon } from './Icons'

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
const DOCK_KEY = 'duct-design:tool-dock'
const AVOID = ['.toolbar', '.viewbar', '.floating-left', '.floating-right']

// Layout, in px from the pill's outer corner. THICK matches --bar-h in tokens.css.
const THICK = 40
const PAD = 4
const BTN = THICK - 2 * PAD
const GAP = 2
const GRIP = 14
const FIRST = PAD + GRIP + GAP
const SEP = 7 // the room the line before Design takes
const BORDER = 1 // children are placed from inside the pill's border
const TUCK = 14 // a shown name's padding that overlaps the icon's room, lying flat
const ARROW_ROOM = 26 // kept clear past the strip's end, for the names arrow

export function ToolPalette({ tool, disabled, onTool, snap, onSnap, ortho, onOrtho, obstacles }: Props) {
  const [names, setNames] = useState(() => {
    try {
      return localStorage.getItem(NAMES_KEY) !== 'off'
    } catch {
      return true
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(NAMES_KEY, names ? 'on' : 'off')
    } catch {
      // Not remembered; nothing lost.
    }
  }, [names])

  const tools = TOOLS.filter(({ id }) => obstacles || id !== 'obstacle')
  const before = tools.length + 2 // the tools, Snap and Ortho; then the line, then Design
  // The names' widths, for lying flat with the names shown inside the buttons.
  const nameEls = useRef<(HTMLSpanElement | null)[]>([])
  const [nameW, setNameW] = useState<number[]>([])
  useLayoutEffect(() => {
    const measure = () => setNameW(nameEls.current.map((e) => e?.offsetWidth ?? 0))
    measure()
    void document.fonts?.ready.then(measure)
  }, [before])
  /** Each item's start and width along the line (Design after the line), and the strip's length. */
  const layout = (inline: boolean) => {
    const starts: number[] = []
    const widths: number[] = []
    let p = FIRST
    for (let i = 0; i <= before; i++) {
      if (i === before) p += SEP
      starts.push(p)
      widths.push(inline ? BTN + (nameW[i] ?? 0) - TUCK : BTN)
      p += widths[i] + GAP
    }
    return { starts, widths, long: p - GAP + PAD }
  }
  const dock = useDockableToolbar({ storageKey: DOCK_KEY, thick: THICK, long: layout(false).long, flatLong: layout(names).long, endRoom: ARROW_ROOM, avoid: AVOID })
  const { ref, vertical } = dock
  const inline = !vertical && names
  const line = layout(inline)
  /** Where something `along` px down the line sits. */
  const at = (along: number, across = PAD) => ({
    transform: `translate(${(vertical ? across : along) - BORDER}px, ${(vertical ? along : across) - BORDER}px)`,
  })
  const item = (i: number) => ({ ...at(line.starts[i]), ...(vertical ? {} : { width: line.widths[i] }) })

  return (
    <div
      ref={ref}
      className="palette"
      role="toolbar"
      aria-label="Tools"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      data-edge={dock.edge}
      data-names={names}
      data-inline={inline || undefined}
      data-dragging={dock.dragging || undefined}
      data-ready={dock.ready || undefined}
      style={{ width: dock.w, height: dock.h, transform: `translate(${dock.x}px, ${dock.y}px)`, '--btn': `${BTN}px`, '--grip': `${GRIP}px` } as CSSProperties}
    >
      <button className="icon palette-grip" aria-label="Move toolbar" title="Drag to move the tools; arrow keys dock them on an edge" style={at(PAD)} {...dock.handle}>
        <GripIcon />
      </button>
      {tools.map(({ id, label, key, Icon }, i) => (
        <button
          key={id}
          className="icon tool"
          style={item(i)}
          aria-pressed={tool === id}
          aria-label={label}
          disabled={disabled && id !== 'select'}
          onClick={() => onTool(id)}
        >
          <Icon />
          <span className="tool-name" aria-hidden ref={(e) => void (nameEls.current[i] = e)}>
            {label} <kbd>{key}</kbd>
          </span>
        </button>
      ))}
      <button className="icon tool" style={item(before - 2)} aria-pressed={snap} aria-label="Snap: line items up with each other" onClick={onSnap}>
        <SnapIcon />
        <span className="tool-name" aria-hidden ref={(e) => void (nameEls.current[before - 2] = e)}>
          Snap <kbd>F3</kbd>
        </span>
      </button>
      <button className="icon tool" style={item(before - 1)} aria-pressed={ortho} aria-label="Ortho: duct straights along X or Y only" onClick={onOrtho}>
        <OrthoIcon />
        <span className="tool-name" aria-hidden ref={(e) => void (nameEls.current[before - 1] = e)}>
          Ortho <kbd>F8</kbd>
        </span>
      </button>
      <span className="palette-sep" style={at(line.starts[before] - SEP - GAP + (SEP + GAP - 1) / 2, PAD + 4)} />
      {/* Not wired yet: routes and sizes the ducts in a later step. */}
      <button className="icon tool primary" style={item(before)} disabled={disabled} aria-label="Design the ducts (coming next)" onClick={() => {}}>
        <DesignIcon />
        <span className="tool-name" aria-hidden ref={(e) => void (nameEls.current[before] = e)}>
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
