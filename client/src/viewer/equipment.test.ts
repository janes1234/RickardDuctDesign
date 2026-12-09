import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { isClear } from './equipment'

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
