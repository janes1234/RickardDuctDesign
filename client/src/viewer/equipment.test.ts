import * as THREE from 'three'
import { describe, expect, it, test } from 'vitest'
import { isClear, nearestOnSegments, unlinkedDiffusers } from './equipment'

const slab = new THREE.Box3(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(10, 0, 10)) // top at y = 0
const size = { w: 0.6, d: 0.6, h: 0.3 }

describe('isClear', () => {
  it('lets a box stand on a slab (touching is not a clash)', () => {
    expect(isClear(new THREE.Vector3(5, 0, 5), size, [slab])).toBe(true)
  })
  it('flags a box that sinks into a slab', () => {
    expect(isClear(new THREE.Vector3(5, -0.1, 5), size, [slab])).toBe(false)
  })
  it('is clear with nothing around', () => {
    expect(isClear(new THREE.Vector3(20, 0, 20), size, [slab])).toBe(true)
  })
})

test('flex reach: nearest point on a duct centreline, in 3D', () => {
  const segs: [THREE.Vector3, THREE.Vector3][] = [[new THREE.Vector3(0, 3, 0), new THREE.Vector3(10, 3, 0)]]
  const near = nearestOnSegments(new THREE.Vector3(4, 2, 1), segs)!
  expect(near.at.toArray()).toEqual([4, 3, 0])
  expect(near.d).toBeCloseTo(Math.SQRT2)
  expect(nearestOnSegments(new THREE.Vector3(12, 3, 0), segs)!.d).toBeCloseTo(2) // past the end
  expect(nearestOnSegments(new THREE.Vector3(), [])).toBeNull()
})

test('unlinked diffusers: none of the ducts within 1.5 m of the top centre', () => {
  const d = (id: string, x: number) => ({ id, kind: 'diffuser' as const, name: id, storeyGuid: 's', at: { x, y: 0, z: 2.7 }, size: { w: 0.6, d: 0.6, h: 0.3 }, airflowLps: null })
  const duct = { id: 'r', storeyGuid: 's', points: [{ x: 0, y: 1, z: 3.5 }, { x: 5, y: 1, z: 3.5 }], branch: 1 }
  // Top at z 3.0: 1 m across and 0.5 m up from the duct is 1.12 m; at x 7 it is past the end.
  expect(unlinkedDiffusers([d('near', 2), d('far', 7)], [duct]).map((e) => e.id)).toEqual(['far'])
  expect(unlinkedDiffusers([d('a', 2)], []).map((e) => e.id)).toEqual(['a'])
})
