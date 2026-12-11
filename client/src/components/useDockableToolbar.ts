// A floating pill that is dragged by its handle and docks on the nearest edge of its container
// (the offsetParent): upright on the left and right, flat on the top and bottom. Where it docks
// is kept in localStorage. The hook only works out the position and orientation; the pill draws
// itself from them (see ToolPalette).
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

export type Edge = 'left' | 'top' | 'right' | 'bottom'
/** Docked on `edge`, with its top-left `offset` px along it, or centred on it. */
export interface Dock {
  edge: Edge
  offset: number
  centred: boolean
}
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export const MARGIN = 12 // from the edge (--s3, like the other bars), and from the bars it keeps clear of
const SNAP = 48 // centre this near the edge's middle: centred
const HYSTERESIS = 8 // a new edge must be this much nearer, so the strip does not flicker on a diagonal
const EDGES: Edge[] = ['left', 'top', 'right', 'bottom']

export const isVertical = (e: Edge) => e === 'left' || e === 'right'
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** The edge nearest the point; the current one keeps it on a near tie. */
export function nearestEdge(p: { x: number; y: number }, W: number, H: number, current?: Edge): Edge {
  const d: Record<Edge, number> = { left: p.x, top: p.y, right: W - p.x, bottom: H - p.y }
  let best = current ?? 'left'
  let bestD = current ? d[current] - HYSTERESIS : Infinity
  for (const e of EDGES) if (d[e] < bestD) [best, bestD] = [e, d[e]]
  return best
}

/** Where a `w` × `h` pill docked at `dock` goes, slid along the edge off any box in `avoid`. */
export function dockBox(dock: Dock, { w, h }: { w: number; h: number }, W: number, H: number, avoid: Box[] = []): Box {
  const v = isVertical(dock.edge)
  const len = v ? h : w
  const max = (v ? H : W) - MARGIN - len
  const along = clamp(dock.centred ? ((v ? H : W) - len) / 2 : dock.offset, MARGIN, max)
  const across = { left: MARGIN, top: MARGIN, right: W - MARGIN - w, bottom: H - MARGIN - h }[dock.edge]
  const b: Box = v ? { x: across, y: along, w, h } : { x: along, y: across, w, h }
  const k = v ? 'y' : 'x'
  const clear = (p: number) => !avoid.some((o) => hits({ ...b, [k]: p }, o))
  if (clear(b[k])) return b
  // The nearest spot along the edge that clears every bar: beside one of them.
  const spots = avoid.flatMap((o) => (v ? [o.y - MARGIN - h, o.y + o.h + MARGIN] : [o.x - MARGIN - w, o.x + o.w + MARGIN]))
  const fit = spots.filter((p) => p >= MARGIN && p <= max && clear(p)).sort((p, q) => Math.abs(p - b[k]) - Math.abs(q - b[k]))[0]
  if (fit !== undefined) {
    b[k] = fit
    return b
  }
  // No room along the edge (a narrow window): step off the bars in the way, away from the edge.
  const inWay = avoid.filter((o) => hits(b, o))
  if (dock.edge === 'top') b.y = Math.min(Math.max(...inWay.map((o) => o.y + o.h)) + MARGIN, H - MARGIN - h)
  else if (dock.edge === 'bottom') b.y = Math.max(Math.min(...inWay.map((o) => o.y)) - MARGIN - h, MARGIN)
  else if (dock.edge === 'left') b.x = Math.min(Math.max(...inWay.map((o) => o.x + o.w)) + MARGIN, W - MARGIN - w)
  else b.x = Math.max(Math.min(...inWay.map((o) => o.x)) - MARGIN - w, MARGIN)
  return b
}

/** The dock for a pill dropped at `b` on `edge`. */
export function dockAt(b: Box, edge: Edge, W: number, H: number): Dock {
  const v = isVertical(edge)
  const mid = Math.abs((v ? b.y + b.h / 2 - H / 2 : b.x + b.w / 2 - W / 2))
  return { edge, offset: Math.round(v ? b.y : b.x), centred: mid <= SNAP }
}

function load(key: string): Dock | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? 'null')
    return EDGES.includes(d?.edge) && Number.isFinite(d.offset) ? { edge: d.edge, offset: d.offset, centred: !!d.centred } : null
  } catch {
    return null
  }
}

interface Options {
  storageKey: string
  /** The pill's size standing upright (thickness × length); lying flat it swaps. */
  thick: number
  long: number
  /** Its length lying flat, if not the same. */
  flatLong?: number
  /** Room kept clear past its end (down, or to the right) for something that hangs off it. */
  endRoom?: number
  /** Selectors of other floating bars in the container to keep clear of. */
  avoid: string[]
  initial?: Dock
}

export function useDockableToolbar({ storageKey, thick, long, flatLong = long, endRoom = 0, avoid, initial = { edge: 'left', offset: 0, centred: true } }: Options) {
  const ref = useRef<HTMLDivElement>(null)
  const [dock, setDock] = useState<Dock>(() => load(storageKey) ?? initial)
  const [pos, setPos] = useState({ x: MARGIN, y: MARGIN })
  const [drag, setDrag] = useState<{ x: number; y: number; edge: Edge } | null>(null)
  const [ready, setReady] = useState(false) // no glide in from 0,0 on first paint
  const grab = useRef({ dx: 0, dy: 0 })
  const sizeOf = (e: Edge) => (isVertical(e) ? { w: thick, h: long } : { w: flatLong, h: thick })
  /** Its size with the end room, for docking. */
  const roomOf = (e: Edge) => (isVertical(e) ? { w: thick, h: long + endRoom } : { w: flatLong + endRoom, h: thick })

  /** The container in its own (unscaled) pixels, and the bars to avoid in them. */
  const frame = () => {
    const el = ref.current
    const c = el?.offsetParent as HTMLElement | null
    if (!el || !c) return null
    const r = c.getBoundingClientRect()
    const k = r.width / c.offsetWidth || 1 // a CSS scale on the container
    const local = (x: number, y: number) => ({ x: (x - r.left) / k - c.clientLeft, y: (y - r.top) / k - c.clientTop })
    const boxes = avoid.flatMap((s) => [...c.querySelectorAll(s)])
      .filter((e) => e !== el)
      .map((e) => e.getBoundingClientRect())
      .filter((b) => b.width && b.height)
      .map((b) => ({ ...local(b.left, b.top), w: b.width / k, h: b.height / k }))
    return { el, local, k, W: c.clientWidth, H: c.clientHeight, avoid: boxes }
  }

  const place = () => {
    const f = frame()
    if (f) setPos(dockBox(dock, roomOf(dock.edge), f.W, f.H, f.avoid))
  }
  const placeRef = useRef(place)
  useLayoutEffect(() => {
    placeRef.current = place
    place()
  }, [dock, thick, long, flatLong, endRoom]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(id)
  }, [])
  // The window or the other bars change size: re-clamp.
  useEffect(() => {
    const c = ref.current?.offsetParent
    if (!c) return
    const ro = new ResizeObserver(() => placeRef.current())
    ro.observe(c)
    avoid.forEach((s) => c.querySelectorAll(s).forEach((e) => e !== ref.current && ro.observe(e)))
    return () => ro.disconnect()
  }, [avoid.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(dock))
    } catch {
      // Storage full or blocked: the dock just is not remembered.
    }
  }, [dock, storageKey])

  const handle = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      const f = frame()
      if (e.button !== 0 || !f) return
      e.currentTarget.setPointerCapture(e.pointerId)
      const r = f.el.getBoundingClientRect() // where it is now, even mid-glide
      const at = f.local(r.left, r.top)
      const p = f.local(e.clientX, e.clientY)
      grab.current = { dx: p.x - at.x, dy: p.y - at.y }
      setDrag({ ...at, edge: dock.edge })
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const f = frame()
      if (!drag || !f) return
      const p = f.local(e.clientX, e.clientY)
      const edge = nearestEdge({ x: clamp(p.x, 0, f.W), y: clamp(p.y, 0, f.H) }, f.W, f.H, drag.edge)
      // The handle turns with the pill (its corner stays put): turn the grab point with it.
      if (isVertical(edge) !== isVertical(drag.edge)) grab.current = { dx: grab.current.dy, dy: grab.current.dx }
      const { w, h } = sizeOf(edge)
      setDrag({ x: clamp(p.x - grab.current.dx, 0, f.W - w), y: clamp(p.y - grab.current.dy, 0, f.H - h), edge })
    },
    onPointerUp() {
      const f = frame()
      if (drag && f) {
        const d = dockAt({ ...drag, ...sizeOf(drag.edge) }, drag.edge, f.W, f.H)
        setPos(dockBox(d, roomOf(d.edge), f.W, f.H, f.avoid))
        setDock(d)
      }
      setDrag(null)
    },
    onPointerCancel() {
      setDrag(null)
    },
    /** Arrow keys dock it, centred, on that edge. */
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      const edge = ({ ArrowLeft: 'left', ArrowUp: 'top', ArrowRight: 'right', ArrowDown: 'bottom' } as Record<string, Edge | undefined>)[e.key]
      if (!edge) return
      e.preventDefault()
      setDock({ edge, offset: 0, centred: true })
    },
  }

  const edge = drag?.edge ?? dock.edge
  return { ref, ...(drag ?? pos), ...sizeOf(edge), edge, vertical: isVertical(edge), dragging: !!drag, ready, handle }
}
