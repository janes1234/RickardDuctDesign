import { describe, expect, it } from 'vitest'
import { nearestSlot, slotBox, SLOTS, type Anchors } from './paletteSlots'

const a: Anchors = {
  W: 1000,
  H: 800,
  fileBar: { x: 12, y: 12, w: 400, h: 48 },
  viewBar: { x: 760, y: 12, w: 228, h: 48 },
  bottomLeft: { x: 12, y: 754, w: 130, h: 34 },
  bottomRight: { x: 850, y: 754, w: 138, h: 34 },
}
const upright = { w: 40, h: 320 }
const flat = { w: 320, h: 40 }

describe('tool strip slots', () => {
  it('sit beside the other bars', () => {
    expect(slotBox('left-start', upright, a)).toMatchObject({ x: 12, y: 72 }) // under the file bar
    expect(slotBox('top-start', flat, a)).toMatchObject({ x: 424, y: 16 }) // right of it, same row
    expect(slotBox('top-end', flat, a).x).toBe(760 - 12 - 320) // left of the view bar
    expect(slotBox('right-start', upright, a)).toMatchObject({ x: 948, y: 72 }) // under the view bar
    expect(slotBox('left-center', upright, a).y).toBe(240)
    expect(slotBox('bottom-start', flat, a)).toMatchObject({ x: 154, y: 748 }) // right of Controls
  })

  it('stay inside the workspace', () => {
    const tiny = { ...a, W: 300, H: 200 }
    for (const s of SLOTS) {
      const b = slotBox(s, s.startsWith('left') || s.startsWith('right') ? upright : flat, tiny)
      expect(b.x).toBeGreaterThanOrEqual(12)
      expect(b.y).toBeGreaterThanOrEqual(12)
    }
  })

  it('drop under the bars when there is no room between them', () => {
    const narrow = { ...a, W: 700, viewBar: { x: 300, y: 12, w: 388, h: 48 } }
    const b = slotBox('top-center', flat, narrow)
    expect(b.y).toBe(72) // under the file bar, not over it
  })

  it('snap to the nearest', () => {
    const boxes = Object.fromEntries(SLOTS.map((s) => [s, slotBox(s, s.startsWith('left') || s.startsWith('right') ? upright : flat, a)])) as never
    expect(nearestSlot({ x: 30, y: 400 }, boxes)).toBe('left-center')
    expect(nearestSlot({ x: 500, y: 30 }, boxes)).toBe('top-center')
    expect(nearestSlot({ x: 970, y: 700 }, boxes)).toBe('right-end')
  })
})
