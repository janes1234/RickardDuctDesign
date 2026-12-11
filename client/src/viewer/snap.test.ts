import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { snapAlign } from './equipment'

const up = new THREE.Vector3(0, 1, 0)
const v = (x: number, z: number) => new THREE.Vector3(x, 0, z)

describe('snapAlign', () => {
  it('lines up with the nearest item on each axis within the tolerance', () => {
    const at = v(1.04, 5.02)
    snapAlign(at, [v(1, 0), v(1.1, 3), v(9, 5)], up, 0.1)
    expect([at.x, at.z]).toEqual([1, 5])
  })
  it('leaves it alone when nothing is near', () => {
    const at = v(3, 3)
    snapAlign(at, [v(1, 1)], up, 0.1)
    expect([at.x, at.z]).toEqual([3, 3])
  })
  it('does not move it along the depth of a side view', () => {
    const at = v(1.05, 2.05)
    snapAlign(at, [v(1, 2)], new THREE.Vector3(0, 0, 1), 0.1)
    expect([at.x, at.z]).toEqual([1, 2.05])
  })
})

describe('snapAlign up and down', () => {
  it('lines heights up from a side when asked to', () => {
    const at = new THREE.Vector3(5, 2.68, 0)
    snapAlign(at, [new THREE.Vector3(1, 2.7, 0)], new THREE.Vector3(0, 0, 1), 0.05, ['x', 'y', 'z'])
    expect(at.y).toBe(2.7)
  })
  it('never moves heights from above', () => {
    const at = new THREE.Vector3(5, 2.68, 0)
    snapAlign(at, [new THREE.Vector3(1, 2.7, 0)], up, 0.05, ['x', 'y', 'z'])
    expect(at.y).toBe(2.68)
  })
})
