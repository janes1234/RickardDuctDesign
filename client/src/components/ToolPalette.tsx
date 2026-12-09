// Floating tool palette over the workspace: Select, Diffuser, AHU, Ducting.
// Starts top centre; drag the grip to move it anywhere in the workspace (the spot is kept).
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { AhuIcon, DiffuserIcon, DuctIcon, GripIcon, SelectIcon } from './Icons'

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

const POS_KEY = 'duct-design:palette'
type Pos = { x: number; y: number } | null

export function ToolPalette({ tool, disabled, onTool }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  // null: the default spot, top centre (done in CSS so it follows workspace resizes).
  const [pos, setPos] = useState<Pos>(() => {
    try {
      return JSON.parse(localStorage.getItem(POS_KEY) ?? 'null') as Pos
    } catch {
      return null
    }
  })
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    localStorage.setItem(POS_KEY, JSON.stringify(pos))
  }, [pos])

  // Keep it inside the workspace when the window or the side panels change size.
  useEffect(() => {
    const el = ref.current
    const parent = el?.offsetParent as HTMLElement | null
    if (!el || !parent) return
    const ro = new ResizeObserver(() => {
      setPos((p) =>
        p && {
          x: Math.min(Math.max(0, p.x), Math.max(0, parent.clientWidth - el.offsetWidth)),
          y: Math.min(Math.max(0, p.y), Math.max(0, parent.clientHeight - el.offsetHeight)),
        },
      )
    })
    ro.observe(parent)
    return () => ro.disconnect()
  }, [])

  const startDrag = (e: ReactPointerEvent) => {
    const el = ref.current
    const parent = el?.offsetParent as HTMLElement | null
    if (!el || !parent || e.button !== 0) return
    e.preventDefault()
    const handle = e.currentTarget as HTMLElement
    handle.setPointerCapture(e.pointerId)
    const dx = e.clientX - el.offsetLeft
    const dy = e.clientY - el.offsetTop
    setDragging(true)
    const move = (ev: PointerEvent) => {
      setPos({
        x: Math.min(Math.max(0, ev.clientX - dx), parent.clientWidth - el.offsetWidth),
        y: Math.min(Math.max(0, ev.clientY - dy), parent.clientHeight - el.offsetHeight),
      })
    }
    const up = () => {
      setDragging(false)
      handle.removeEventListener('pointermove', move)
      handle.removeEventListener('pointerup', up)
      handle.removeEventListener('pointercancel', up)
    }
    handle.addEventListener('pointermove', move)
    handle.addEventListener('pointerup', up)
    handle.addEventListener('pointercancel', up)
  }

  return (
    <div
      ref={ref}
      className="palette"
      role="toolbar"
      aria-label="Tools"
      data-dragging={dragging || undefined}
      style={pos ? { left: pos.x, top: pos.y, transform: 'none' } : undefined}
    >
      <span
        className="palette-grip"
        title="Drag to move · double-click to reset"
        onPointerDown={startDrag}
        onDoubleClick={() => setPos(null)}
      >
        <GripIcon />
      </span>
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
    </div>
  )
}
