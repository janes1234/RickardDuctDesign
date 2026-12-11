// Where the tool strip can dock: three spots on each edge of the workspace, beside the other
// floating bars. On the left and right edges it stands upright; on the top and bottom it lies flat.

export type Edge = 'left' | 'top' | 'right' | 'bottom'
export type Slot = `${Edge}-${'start' | 'center' | 'end'}`
export interface Box {
  x: number
  y: number
  w: number
  h: number
}
/** The workspace's size and the floating bars to keep clear of, in workspace pixels. */
export interface Anchors {
  W: number
  H: number
  fileBar: Box | null
  viewBar: Box | null
  /** The Controls panel (bottom left) and User inputs panel (bottom right). */
  bottomLeft: Box | null
  bottomRight: Box | null
}

export const SLOTS: Slot[] = [
  'left-start', 'left-center', 'left-end',
  'top-start', 'top-center', 'top-end',
  'right-start', 'right-center', 'right-end',
  'bottom-start', 'bottom-center', 'bottom-end',
]
export const DEFAULT_SLOT: Slot = 'left-center'

export const edgeOf = (s: Slot) => s.split('-')[0] as Edge
export const isVertical = (s: Slot) => edgeOf(s) === 'left' || edgeOf(s) === 'right'

const G = 12 // gap to the workspace edge and the other bars

/** Where the strip, `w` × `h` as it stands in that slot, goes. */
export function slotBox(slot: Slot, { w, h }: { w: number; h: number }, a: Anchors): Box {
  const { W, H, fileBar, viewBar, bottomLeft, bottomRight } = a
  const midX = (W - w) / 2
  const midY = (H - h) / 2
  const below = (b: Box | null) => (b ? b.y + b.h + G : G)
  const above = (b: Box | null) => (b ? b.y - G : H - G) - h
  /** Lined up with a bar's middle, as one row with it. */
  const rowWith = (b: Box | null) => (b ? b.y + (b.h - h) / 2 : G)
  const at: Record<Slot, [number, number]> = {
    'left-start': [G, below(fileBar)],
    'left-center': [G, midY],
    'left-end': [G, above(bottomLeft)],
    'right-start': [W - G - w, below(viewBar)],
    'right-center': [W - G - w, midY],
    'right-end': [W - G - w, above(bottomRight)],
    'top-start': [fileBar ? fileBar.x + fileBar.w + G : G, rowWith(fileBar)],
    'top-center': [midX, rowWith(fileBar ?? viewBar)],
    'top-end': [(viewBar ? viewBar.x : W) - G - w, rowWith(viewBar)],
    'bottom-start': [bottomLeft ? bottomLeft.x + bottomLeft.w + G : G, H - G - h],
    'bottom-center': [midX, H - G - h],
    'bottom-end': [(bottomRight ? bottomRight.x : W) - G - w, H - G - h],
  }
  const clamp = (v: number, max: number) => Math.max(G, Math.min(v, max))
  const box = { x: clamp(at[slot][0], W - G - w), y: 0, w, h }
  box.y = clamp(at[slot][1], H - G - h)
  // No room beside a bar (a narrow window): go under a bar at the top, over one at the bottom.
  for (const b of [fileBar, viewBar, bottomLeft, bottomRight]) {
    if (b && box.x < b.x + b.w && b.x < box.x + w && box.y < b.y + b.h && b.y < box.y + h) {
      box.y = clamp(b.y < H / 2 ? b.y + b.h + G : b.y - G - h, H - G - h)
    }
  }
  return box
}

/** The slot whose box centre is nearest the point. */
export function nearestSlot(p: { x: number; y: number }, boxes: Record<Slot, Box>): Slot {
  let best = DEFAULT_SLOT
  let bestD = Infinity
  for (const s of SLOTS) {
    const b = boxes[s]
    const d = (b.x + b.w / 2 - p.x) ** 2 + (b.y + b.h / 2 - p.y) ** 2
    if (d < bestD) [best, bestD] = [s, d]
  }
  return best
}
