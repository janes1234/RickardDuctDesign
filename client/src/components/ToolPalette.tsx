// Tool strip docked on an edge of the workspace (dragged by its grip between the slots in
// paletteSlots.ts), always visible: Select, Diffuser,
// AHU, Ducting, Measure, the Snap and Ortho toggles, and, set apart below them, Design (routes and sizes the ducts).
// Each tool has its name floating beside it; an arrow that shows on hover hides the names.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { DEFAULT_SLOT, edgeOf, isVertical, nearestSlot, slotBox, SLOTS, type Anchors, type Box, type Slot } from './paletteSlots'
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
const SLOT_KEY = 'duct-design:tool-slot'


/** The workspace's size and the other floating bars, relative to the workspace. */
function anchorsOf(ws: HTMLElement): Anchors {
  const r = ws.getBoundingClientRect()
  const box = (sel: string): Box | null => {
    const b = ws.querySelector(sel)?.getBoundingClientRect()
    return b ? { x: b.left - r.left, y: b.top - r.top, w: b.width, h: b.height } : null
  }
  return { W: r.width, H: r.height, fileBar: box('.toolbar'), viewBar: box('.viewbar'), bottomLeft: box('.floating-left'), bottomRight: box('.floating-right') }
}

export function ToolPalette({ tool, disabled, onTool, snap, onSnap, ortho, onOrtho, obstacles }: Props) {
  const [names, setNames] = useState(() => localStorage.getItem(NAMES_KEY) !== 'off')
  useEffect(() => localStorage.setItem(NAMES_KEY, names ? 'on' : 'off'), [names])
  const [slot, setSlot] = useState<Slot>(() => {
    const saved = localStorage.getItem(SLOT_KEY) as Slot
    return SLOTS.includes(saved) ? saved : DEFAULT_SLOT
  })
  useEffect(() => localStorage.setItem(SLOT_KEY, slot), [slot])
  const strip = useRef<HTMLDivElement>(null)
  const drag = useRef<{ dx: number; dy: number; target: Slot } | null>(null)

  /** The strip's size if it stood in slot `s` (upright on the sides, flat on top and bottom). */
  const sizeIn = (s: Slot) => {
    const b = strip.current!.getBoundingClientRect()
    return isVertical(s) === isVertical(slot) ? { w: b.width, h: b.height } : { w: b.height, h: b.width }
  }
  const moveTo = (x: number, y: number) => {
    strip.current!.style.left = `${x}px`
    strip.current!.style.top = `${y}px`
  }
  const place = () => {
    const ws = strip.current?.offsetParent as HTMLElement | null
    if (!ws || drag.current) return
    const b = slotBox(slot, sizeIn(slot), anchorsOf(ws))
    moveTo(b.x, b.y)
  }
  const placeRef = useRef(place)
  useLayoutEffect(() => {
    placeRef.current = place
    place()
  })
  // The other bars change size (a longer project name, the Controls panel opening): follow them.
  useEffect(() => {
    const ws = strip.current?.offsetParent
    if (!ws) return
    const ro = new ResizeObserver(() => placeRef.current())
    ro.observe(ws)
    ws.querySelectorAll('.toolbar, .viewbar, .floating').forEach((e) => ro.observe(e))
    return () => ro.disconnect()
  }, [])

  /** Applies a change of the strip's place with a glide: each tool slides from where it was to
   *  where it lands, while a stand-in box reshapes from the old outline to the new one. Nothing
   *  fades; with reduced motion it just moves. */
  const glide = (update: () => void) => {
    const el = strip.current
    const ws = el?.offsetParent as HTMLElement | null
    if (!el || !ws || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
    const kids = [...el.children].filter((k): k is HTMLElement => k instanceof HTMLButtonElement && !k.classList.contains('names-toggle'))
    const from = el.getBoundingClientRect()
    const was = kids.map((k) => k.getBoundingClientRect())
    flushSync(update)
    const to = el.getBoundingClientRect()
    const timing = { duration: 320, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' }
    kids.forEach((k, i) => {
      const now = k.getBoundingClientRect()
      const dx = was[i].left - now.left
      const dy = was[i].top - now.top
      if (dx || dy) k.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], timing)
    })
    const w = ws.getBoundingClientRect()
    const box = (r: DOMRect) => ({ left: `${r.left - w.left}px`, top: `${r.top - w.top}px`, width: `${r.width}px`, height: `${r.height}px` })
    const stand = document.createElement('div')
    stand.className = 'palette-box'
    ws.appendChild(stand)
    el.classList.add('gliding')
    void stand
      .animate([box(from), box(to)], { ...timing, fill: 'forwards' })
      .finished.catch(() => {})
      .finally(() => {
        stand.remove()
        el.classList.remove('gliding')
      })
  }

  const edge = edgeOf(slot)
  return (
    <>
    <div ref={strip} className="palette" role="toolbar" aria-label="Tools" aria-orientation={isVertical(slot) ? 'vertical' : 'horizontal'} data-edge={edge} data-names={names}>
      <button
        className="icon palette-grip"
        title="Drag to move the tools; arrow keys move them between spots"
        aria-label={`Move the tools (now ${slot.replace('-', ' ')})`}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const b = strip.current!.getBoundingClientRect()
          drag.current = { dx: e.clientX - b.left, dy: e.clientY - b.top, target: slot }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          const ws = strip.current?.offsetParent as HTMLElement | null
          if (!d || !ws) return
          const r = ws.getBoundingClientRect()
          const x = e.clientX - r.left - d.dx
          const y = e.clientY - r.top - d.dy
          moveTo(x, y)
          const a = anchorsOf(ws)
          const boxes = Object.fromEntries(SLOTS.map((s) => [s, slotBox(s, sizeIn(s), a)])) as Record<Slot, Box>
          const b = strip.current!.getBoundingClientRect()
          d.target = nearestSlot({ x: x + b.width / 2, y: y + b.height / 2 }, boxes)
        }}
        onPointerUp={() => {
          const d = drag.current
          drag.current = null
          if (d && d.target !== slot) glide(() => setSlot(d.target))
          else glide(place)
        }}
        onPointerCancel={() => {
          drag.current = null
          glide(place)
        }}
        onKeyDown={(e) => {
          const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
          if (!step) return
          e.preventDefault()
          glide(() => setSlot(SLOTS[(SLOTS.indexOf(slot) + step + SLOTS.length) % SLOTS.length]))
        }}
      >
        <GripIcon />
      </button>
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
    </>
  )
}
