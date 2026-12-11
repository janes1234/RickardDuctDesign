import { describe, expect, it } from 'vitest'
import { dockAt, dockBox, MARGIN, nearestEdge } from './useDockableToolbar'

const W = 1000
const H = 600
const upright = { w: 52, h: 296 }
const flat = { w: 296, h: 52 }

describe('useDockableToolbar geometry', () => {
  it('picks the nearest edge, holding the current one on a near tie', () => {
    expect(nearestEdge({ x: 10, y: 300 }, W, H)).toBe('left')
    expect(nearestEdge({ x: 500, y: 590 }, W, H)).toBe('bottom')
    expect(nearestEdge({ x: 100, y: 96 }, W, H, 'left')).toBe('left') // top is 4px nearer: not enough
    expect(nearestEdge({ x: 100, y: 80 }, W, H, 'left')).toBe('top')
  })

  it('docks 16px off the edge, centred or at the offset, clamped inside', () => {
    expect(dockBox({ edge: 'left', offset: 0, centred: true }, upright, W, H)).toEqual({ x: MARGIN, y: 152, w: 52, h: 296 })
    expect(dockBox({ edge: 'bottom', offset: 900, centred: false }, flat, W, H)).toEqual({ x: W - MARGIN - 296, y: H - MARGIN - 52, w: 296, h: 52 })
    expect(dockBox({ edge: 'right', offset: 40, centred: false }, upright, W, H).x).toBe(W - MARGIN - 52)
  })

  it('slides along the edge off a bar in the way', () => {
    const viewBar = { x: 800, y: 16, w: 184, h: 48 }
    const b = dockBox({ edge: 'top', offset: 690, centred: false }, flat, W, H, [viewBar])
    expect(b).toEqual({ x: 800 - MARGIN - 296, y: MARGIN, w: 296, h: 52 })
  })

  it('snaps to centred within 48px of the middle', () => {
    expect(dockAt({ x: 16, y: 152 + 40, w: 52, h: 296 }, 'left', W, H)).toEqual({ edge: 'left', offset: 192, centred: true })
    expect(dockAt({ x: 16, y: 152 + 60, w: 52, h: 296 }, 'left', W, H).centred).toBe(false)
  })
})

describe('no room along the edge', () => {
  it('steps off the bars, away from the edge', () => {
    const fileBar = { x: 12, y: 12, w: 362, h: 48 }
    const viewBar = { x: 502, y: 12, w: 366, h: 48 }
    const b = dockBox({ edge: 'top', offset: 300, centred: false }, { w: 437, h: 52 }, 880, 850, [fileBar, viewBar])
    expect(b.y).toBe(60 + MARGIN)
  })
})
